// The AI chat under a resume or cover letter (sc-292): one AiSession per chat,
// under an id the renderer chooses for each session, found by the document's
// front matter id (sc-290). The document lives in the renderer's
// editor, so every message brings its text, and this keeps the copy the model
// last knew, and of its look file, applies the model's edits to them
// (resumeChatEdits.ts) and sends the results back. Nothing is written to disk here: the editor saves. Sessions are
// in memory; a stopped chat carries on by being sent the conversation so far.
import { prepareAiTask, type AiTaskTurnEnd } from './aiTask'
import { AiConversation, AiConversations, FixUps, liveUserChats } from './aiConversation'
import { joinTurn, userTurn, type AiTurnText } from './aiTrace'
import { fillPrompt, readPrompt } from './prompts'
import { TaggedBlockFilter } from './taggedBlocks'
import {
    applyEditBlock,
    applyStyleEditBlock,
    type EditError,
    EDIT_CLOSE,
    EDIT_OPEN,
    STYLE_EDIT_CLOSE,
    STYLE_EDIT_OPEN,
} from './resumeChatEdits'
import { MAX_TEMPLATE_BYTES } from '../render/documentTemplate'
import {
    SHORTEN_GUIDANCE,
    checksPrompt,
    draftProblems,
    renderDraft,
    shortenPrompt,
    type Draft,
    type DraftRenderer,
} from './resumeChatChecks'
import { documentValidationSettings } from '../../shared/resumeValidation'
import { historyText, journalText, listingText } from './chatContext'
import { takeResumeBuild, trackResumeBuild, type BuildJob } from './resumeBuild'
import { ChatLog, chatKeyOf } from './chatTranscripts'
import { AppError } from '../handlers/shared'
import type { Message } from '../../i18n'
import { GetUser } from '../handlers/userHandler'
import { GetApplicationTracker } from '../handlers/applicationTrackerHandler'
import { ReadDocument } from '../documents/documentFiles'
import { DocumentRoot } from '../documents/documentRoots'
import { DefaultTemplatePath } from '../documents/documentTemplates'
import {
    DOCUMENT_FILE,
    MAX_DOCUMENT_BYTES,
    STYLE_FILE,
    TEMPLATE_FILE,
    parseFrontMatter,
} from '../../shared/documents'
import {
    type ChatStarted,
    MAX_RESUME_CHAT_MESSAGE_LENGTH,
    REJECTED_EDITS,
    type ResumeChatEvent,
    type ResumeChatEventBody,
    type RejectedEdits,
    type ResumeChatStartOptions,
    type ResumeChatStyle,
    type ResumeChatTurn,
    rejectNote,
    undoNote,
} from '../../shared/resumeChat'
import { nowIso } from '../../db/clock'

const PROMPT_DIR = 'resume-chat'
/** Times the problems a reply's edits caused (pages, tables, a broken render) are sent back to fix. */
const MAX_CHECK_ATTEMPTS = 2
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_MASTER_TEXT = 100_000

export type ResumeChatEmitter = (event: ResumeChatEvent) => void

// Null turns the check off; tests swap it so a reply's end stays synchronous.
let draftRenderer: DraftRenderer | null = renderDraft

export function setDraftRenderer(renderer: DraftRenderer | null) {
    draftRenderer = renderer
}

const UNDID_NOTE =
    'The user undid the edits from your last reply that made any: they did not want those changes.'

/** What the user's review of the proposed edits rejected (sc-291); the edits wait for review before they reach the document. */
const REJECTED_NOTES: Record<RejectedEdits, string> = {
    all: 'The user reviewed the edits you proposed and rejected all of them: they did not want those changes.',
    some: 'The user reviewed the edits you proposed and rejected some of them: they did not want those changes.',
}

const documentBlock = (text: string) => `<document>\n${text}\n</document>`
const styleBlock = (text: string) => `<style>\n${text}\n</style>`

/** Which file an edit block changes; errors are kept per file so a fix-up shows only those. */
type EditTarget = 'document' | 'style'

/** The chat's state for the reply in progress; it starts fresh with each reply. */
type ChatReply = {
    /** Separates hidden edit blocks from visible text; one per reply, so no half block outlives it. */
    filter: TaggedBlockFilter
    // Runs on the first filter's output, so neither kind of block reaches the chat.
    styleFilter: TaggedBlockFilter
    /** The renderer was told a hidden edit block is being written; text or an applied edit ends that. */
    editing: boolean
    /** Fix-ups for edits that couldn't be applied. */
    fixUps: FixUps
    /** Why edits this turn were skipped, for the fix-up message. */
    turnErrors: (EditError & { target: EditTarget })[]
    /** The files when the reply was asked for, which the check compares against. */
    base: Draft
    /** An edit landed since the reply started or was last checked. */
    editedSinceCheck: boolean
    /** Fix-ups for problems the check found. */
    checks: FixUps
    /** The user asked to shorten the document, so the check holds this reply to its page limit. */
    shorten: boolean
}

class Chat extends AiConversation<ChatReply> {
    protected traceFilters(reply: ChatReply) {
        return [reply.filter, reply.styleFilter]
    }

    /** The latest post-edit check, kept so a test or a caller can wait for it rather than guess. */
    checked: Promise<void> = Promise.resolve()

    /** The document's page count as the last check rendered it, for the build's usage event. */
    private pages: number | null = null

    constructor(
        readonly id: string,
        /** The document's path in the resume folder, for the check's render. */
        private path: string,
        private emitEvent: ResumeChatEmitter,
        /** The document as the model last knew it, its own edits applied. */
        private text: string,
        /** The look file the same way; null when the renderer couldn't read it. */
        private style: ResumeChatStyle | null,
        /** What the user saw, saved under the document's id. */
        private log: ChatLog,
        /** A "New resume with AI" build whose first reply hasn't ended; null for any other chat. */
        private build: BuildJob | null = null,
    ) {
        super()
    }

    /** Reports the build once, when its first reply ends or the session goes first. */
    endBuild(outcome: 'done' | 'stopped' | 'failed') {
        if (this.build === null) return
        trackResumeBuild(outcome, this.build, this.pages)
        this.build = null
    }

    /**
     * The user's message, behind what changed in the document since the model last saw it.
     * `shortenTo` is the page limit of a shortening request, else null.
     */
    turn({ message, text, undid, rejected, style }: ResumeChatTurn, shortenTo: number | null) {
        const notes: string[] = []
        if (undid) notes.push(UNDID_NOTE)
        if (rejected) notes.push(REJECTED_NOTES[rejected])
        // After an undo or a rejection the text is what the user kept, not an edit of theirs.
        const told = undid || rejected
        if (text !== this.text) {
            notes.push(
                `${told ? 'The document now reads:' : 'The user has edited the document since your last reply. It now reads:'}\n\n${documentBlock(text)}`,
            )
        }
        if (style && style.text !== this.style?.text) {
            notes.push(
                `${told ? 'The style now reads:' : 'The style has changed since your last reply. It now reads:'}\n\n${styleBlock(style.text)}`,
            )
        }
        const note = undid ? undoNote() : rejected ? rejectNote(rejected) : undefined
        this.send(
            joinTurn([...notes, userTurn(message), shortenTo ? shortenPrompt(shortenTo) : null]),
            message,
            text,
            style ?? this.style,
            { note, shorten: shortenTo !== null },
        )
    }

    /** `message` is the user's own part of `prompt`; `note` is the undo line the user saw before it. */
    send(
        prompt: AiTurnText,
        message: string,
        text: string,
        style: ResumeChatStyle | null,
        { note, shorten = false }: { note?: string; shorten?: boolean } = {},
    ) {
        this.beginReply('errors.ai.resumeChat.ended', {
            filter: new TaggedBlockFilter(EDIT_OPEN, EDIT_CLOSE),
            styleFilter: new TaggedBlockFilter(STYLE_EDIT_OPEN, STYLE_EDIT_CLOSE),
            editing: false,
            fixUps: new FixUps(),
            turnErrors: [],
            base: { text, style },
            editedSinceCheck: false,
            checks: new FixUps(MAX_CHECK_ATTEMPTS),
            shorten,
        })
        this.log.user(message, note)
        this.text = text
        this.style = style
        this.sendTurn(prompt)
    }

    private emit(body: ResumeChatEventBody) {
        this.emitEvent({ ...body, sessionId: this.id })
    }

    protected onUsage() {
        const usage = this.sessionUsage()
        if (usage) this.emit({ type: 'usage', usage })
    }

    private emitText(reply: ChatReply, text: string) {
        if (!text) return
        reply.editing = false
        this.log.text(text)
        this.emit({ type: 'text', text })
    }

    /** Streams what the user may see and applies each edit block as it closes. */
    protected onText(text: string) {
        const reply = this.reply
        // Text outside a reply has no reply to show it in.
        if (!reply) return
        this.emitText(reply, reply.styleFilter.push(reply.filter.push(text)))
        this.applyBlocks(reply)
        if (reply.filter.inBlock || reply.styleFilter.inBlock) this.markEditing(reply)
    }

    private applyBlocks(reply: ChatReply) {
        for (const body of reply.filter.takeBlocks()) this.applyBlock(reply, body)
        for (const body of reply.styleFilter.takeBlocks()) this.applyStyleBlock(reply, body)
    }

    private applyBlock(reply: ChatReply, body: string) {
        const result = applyEditBlock(this.text, body)
        if ('error' in result) {
            reply.turnErrors.push({ ...result, target: 'document' })
            return
        }
        if (result.text === this.text) return
        this.text = result.text
        reply.editing = false
        reply.editedSinceCheck = true
        this.emit({ type: 'document', text: result.text })
    }

    private applyStyleBlock(reply: ChatReply, body: string) {
        if (!this.style) {
            reply.turnErrors.push({
                target: 'style',
                error: "The style couldn't be read, so it can't be edited.",
            })
            return
        }
        const result = applyStyleEditBlock(this.style.text, body)
        if ('error' in result) {
            reply.turnErrors.push({ ...result, target: 'style' })
            return
        }
        if (result.text === this.style.text) return
        this.style = { ...this.style, text: result.text }
        reply.editing = false
        reply.editedSinceCheck = true
        this.emit({ type: 'style', text: result.text })
    }

    /**
     * Readies the reply for a hidden turn carrying `prompt`: its errors start afresh, and it
     * stays busy, since to the user this is still the same reply.
     */
    private nextTurn(reply: ChatReply, prompt: string) {
        reply.turnErrors = []
        this.markEditing(reply)
        return prompt
    }

    private markEditing(reply: ChatReply) {
        if (reply.editing) return
        reply.editing = true
        this.emit({ type: 'editing' })
    }

    protected onTurnEnd(end: AiTaskTurnEnd) {
        const reply = this.reply
        if (!reply) return
        if (reply.filter.inBlock) {
            reply.turnErrors.push({
                target: 'document',
                error: `An edit block has no closing ${EDIT_CLOSE} tag.`,
            })
        }
        // What the first filter held back still has to pass the second.
        const held = reply.styleFilter.push(reply.filter.flush())
        this.applyBlocks(reply)
        if (reply.styleFilter.inBlock) {
            reply.turnErrors.push({
                target: 'style',
                error: `A style edit block has no closing ${STYLE_EDIT_CLOSE} tag.`,
            })
        }
        this.emitText(reply, held + reply.styleFilter.flush())
        if (end.noCanary) {
            // Nothing of the reply reached the filters; edits from earlier in it stay. The
            // session ends, and the next message carries the chat on in a fresh one.
            this.endBuild('failed')
            return this.emit({ type: 'error', message: { key: 'errors.ai.resumeChat.noCanary' } })
        }
        if (end.error !== null) {
            this.emit({ type: 'error', message: end.error, ...(end.signIn && { signIn: true }) })
            return this.finishTurn('failed')
        }
        if (!reply.turnErrors.length) return this.checkThenFinish(reply)
        const errors = reply.turnErrors.map((e) => e.error).join(' ')
        const fixing = this.sendFixUp(reply.fixUps, (last) =>
            this.nextTurn(reply, this.fixUpPrompt(reply, last)),
        )
        if (fixing) return
        // The errors are what the model was told, so they stay English
        this.emit({
            type: 'error',
            message: { key: 'errors.ai.resumeChat.editsFailed', params: { errors } },
        })
        this.finishTurn('failed')
    }

    /**
     * Renders the reply's result and, when its edits caused a problem, sends it
     * back to fix, unseen by the user. A fix-up that makes no edits (the model
     * explaining why it can't, or that the user agreed) ends the reply.
     */
    private checkThenFinish(reply: ChatReply) {
        const renderer = draftRenderer
        if (!renderer || !reply.editedSinceCheck) return this.finishTurn()
        reply.editedSinceCheck = false
        reply.editing = false
        this.emit({ type: 'checking' })
        this.checked = this.problems(reply, renderer)
            .then((problems) => this.afterCheck(reply, problems))
            .catch((err: unknown) => {
                // The reply would stay busy forever; its edits are already in, so end it.
                console.warn('[resume-chat] the check after edits failed:', err)
                if (this.reply === reply) this.finishTurn()
            })
    }

    private afterCheck(reply: ChatReply, problems: string[]) {
        // Stopped while rendering: the exit already told the renderer.
        if (this.reply !== reply) return
        if (!problems.length) return this.finishTurn()
        const fixing = this.sendFixUp(reply.checks, () =>
            this.nextTurn(reply, this.checkFixPrompt(reply, problems)),
        )
        if (fixing) return
        this.emit({
            type: 'error',
            message: {
                key: 'errors.ai.resumeChat.problemsLeft',
                params: { problems: problems.join(' ') },
            },
        })
        this.finishTurn()
    }

    private async problems(reply: ChatReply, render: DraftRenderer) {
        const after: Draft = { text: this.text, style: this.style }
        // The result's page count goes to the renderer, which shows it beside edits waiting for review (sc-291).
        const reporting: DraftRenderer = async (path, draft) => {
            const result = await render(path, draft)
            if (draft === after && result?.ok && result.pages !== null && this.reply === reply) {
                this.pages = result.pages
                this.emit({ type: 'checked', pages: result.pages })
            }
            return result
        }
        try {
            const user = await GetUser()
            return await draftProblems({
                path: this.path,
                kind: parseFrontMatter(this.text).kind,
                settings: user.resumeValidation,
                before: reply.base,
                after,
                render: reporting,
                shorten: reply.shorten,
            })
        } catch {
            // A check that can't run isn't the model's problem to fix.
            return []
        }
    }

    /**
     * Asks for fixes to what the check found, with the files as they now read: without
     * them the model may resend edits it thinks were lost, and repeat what they added.
     */
    private checkFixPrompt(reply: ChatReply, problems: string[]) {
        const files = [
            `The document now reads, with your edits applied:\n\n${documentBlock(this.text)}`,
        ]
        if (this.style && this.style.text !== reply.base.style?.text) {
            files.push(`The style now reads:\n\n${styleBlock(this.style.text)}`)
        }
        return [
            `The app rendered the document with your edits, and they caused problems. ${problems.join(' ')}`,
            ...files,
            "Fix the problems with new edit blocks while keeping what the user asked for; don't resend edits " +
                "already applied. If that can't be done, or the user already agreed to it, make no edits and " +
                'tell the user the problem in one short sentence.',
            SHORTEN_GUIDANCE,
        ].join('\n\n')
    }

    /**
     * Asks for corrected blocks. A file comes along whole only when a failed edit on it has no
     * hint, or on the last attempt: the closest lines are usually all a correction needs, but
     * a model that misses twice is working from a wrong picture of the file.
     */
    private fixUpPrompt(reply: ChatReply, last: boolean) {
        const whole = (target: EditTarget) =>
            last || reply.turnErrors.some((e) => e.target === target && !e.hint)
        const failed = new Set(reply.turnErrors.map((e) => e.target))
        const files: string[] = []
        const tags: string[] = []
        if (failed.has('document')) {
            if (whole('document')) {
                files.push(`The document now reads:\n\n${documentBlock(this.text)}`)
            }
            tags.push(`${EDIT_OPEN}...${EDIT_CLOSE}`)
        }
        if (failed.has('style')) {
            if (this.style && whole('style')) {
                files.push(`The style now reads:\n\n${styleBlock(this.style.text)}`)
            }
            tags.push(`${STYLE_EDIT_OPEN}...${STYLE_EDIT_CLOSE}`)
        }
        return [
            'The app could not apply some of your edits; any others were applied.',
            ...reply.turnErrors.map((e) => [e.error, e.hint].filter(Boolean).join(' ')),
            ...files,
            `Reply with only the corrected ${tags.join(' and ')} blocks.`,
        ].join('\n\n')
    }

    /** `outcome` is for a build's usage event: a reply whose problems the check left is still done. */
    private finishTurn(outcome: 'done' | 'failed' = 'done') {
        this.endBuild(outcome)
        const usage = this.endReply()
        this.log.save()
        this.emit({ type: 'turnEnd', ...(usage && { usage }) })
    }

    protected onExit(error: Message | null, signIn?: true) {
        this.endBuild(error ? 'failed' : 'stopped')
        this.log.save()
        this.log.close()
        if (error) this.emit({ type: 'error', message: error, ...(signIn && { signIn }) })
        this.emit({ type: 'ended' })
    }
}

const chats = new AiConversations<Chat>(
    { invalidId: 'errors.ai.resumeChat.invalidId', ended: 'errors.ai.resumeChat.ended' },
    { userChat: true },
)

/** The chat running on the document with this front matter id, for features that add to it. */
export function findResumeChat(documentId: string) {
    return chats.find(documentId)
}

function messageText(text: unknown) {
    if (typeof text !== 'string' || !text.trim()) {
        throw new AppError('errors.ai.resumeChat.messageEmpty')
    }
    if (text.length > MAX_RESUME_CHAT_MESSAGE_LENGTH) {
        throw new AppError('errors.ai.resumeChat.messageTooLong')
    }
    return text.trim()
}

/** The look file as sent, or null for one that is missing or not a look file's shape. */
function styleOf(raw: unknown): ResumeChatStyle | null {
    const s = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
    if (s.name !== STYLE_FILE && s.name !== TEMPLATE_FILE) return null
    if (typeof s.text !== 'string') return null
    if (Buffer.byteLength(s.text, 'utf8') > MAX_TEMPLATE_BYTES) {
        throw new AppError('errors.ai.resumeChat.styleTooLong')
    }
    return { name: s.name, text: s.text }
}

/** The renderer's turn, re-checked: IPC payloads are not trusted. */
function turnOf(raw: unknown): ResumeChatTurn {
    const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
    if (typeof r.text !== 'string' || r.text.length > MAX_DOCUMENT_BYTES) {
        throw new AppError('errors.ai.resumeChat.documentTooLong')
    }
    return {
        message: messageText(r.message),
        text: r.text,
        undid: r.undid === true,
        // An undo of the same edits says more than a rejection of them.
        ...(r.undid !== true &&
            REJECTED_EDITS.includes(r.rejected as RejectedEdits) && {
                rejected: r.rejected as RejectedEdits,
            }),
        style: styleOf(r.style),
        shorten: r.shorten === true,
    }
}

async function listingFor(trackerId: unknown) {
    if (typeof trackerId !== 'string' || !UUID.test(trackerId)) return null
    const tracker = await GetApplicationTracker(trackerId)
    return tracker ? listingText(tracker.jobListing) : null
}

/** The resume every new one starts from, unless the chat is on it. */
export async function masterResume(path: string) {
    try {
        const master = await DefaultTemplatePath('resume')
        if (master === path) return null
        return (await ReadDocument(master)).content.slice(0, MAX_MASTER_TEXT)
    } catch {
        // No resume template, or it can't be read: the chat goes on without one.
        return null
    }
}

/** The document's resume folder, which the model may read, and where the document is in it. */
async function folderOf(path: string) {
    try {
        return path ? await DocumentRoot(path) : null
    } catch {
        // An unsaved or moved document: the chat runs without folder tools.
        return null
    }
}

/** What the model is told it may read; nothing when the provider can't hold reads to the folder. */
function folderText(inside: string | null) {
    if (inside === null) return 'You have no tools: everything you have is in this message.'
    return (
        "You can read the user's other documents with the Read, Glob and Grep tools. Your working " +
        `directory is their resume folder, and this document is \`${inside}/${DOCUMENT_FILE}\` in it. ` +
        'Read others only when they help with what the user asks, such as wording from another ' +
        "tailored resume. You can't change them: edits go only in edit blocks, to this document."
    )
}

/**
 * Starts a chat with its first message. A stopped chat's `history` carries it on. A chat
 * already running on the same document is stopped: one session per document.
 */
export async function StartResumeChat(
    sessionId: string,
    options: ResumeChatStartOptions,
    emit: ResumeChatEmitter,
): Promise<ChatStarted> {
    // Filled in by the start, so a build its failure takes with it is still reported.
    const started: Started = {}
    try {
        await startChat(sessionId, options, emit, started)
    } catch (err) {
        if (started.chat) started.chat.endBuild('failed')
        else if (started.build) trackResumeBuild('failed', started.build, null)
        throw err
    }
    // A stop while it was starting: no session opened, so no reply or exit reports the build.
    if (started.chat?.phaseName === 'opening') started.chat.endBuild('stopped')
    return { liveChats: liveUserChats() }
}

type Started = { build?: BuildJob; chat?: Chat }

function startChat(
    sessionId: string,
    options: ResumeChatStartOptions,
    emit: ResumeChatEmitter,
    started: Started,
) {
    return chats.start(sessionId, async () => {
        const turn = turnOf(options)
        const path = typeof options.path === 'string' ? options.path.slice(0, 1000) : ''
        const history = historyText(options.history)
        const root = await folderOf(path)
        const task = await prepareAiTask('resume-chat', { folder: root?.folder })
        const { user } = task
        const documentId = parseFrontMatter(turn.text).id
        // A document "New resume with AI" just made: its first turn builds it (sc-297).
        const build = await takeResumeBuild(documentId)
        if (build) started.build = build.job
        const [opening, historyPrompt, journal, master, listing] = await Promise.all([
            readPrompt(PROMPT_DIR, 'opening.md'),
            history ? readPrompt(PROMPT_DIR, 'history.md') : null,
            build?.journal ?? journalText(),
            masterResume(path),
            build?.listing ?? listingFor(options.trackerId),
        ])

        const kind = parseFrontMatter(turn.text).kind
        const validation = documentValidationSettings(user.resumeValidation, turn.text)
        const context = fillPrompt(opening, {
            userName: user.firstName?.trim() || 'the user',
            today: nowIso().slice(0, 10),
            name: path.split('/').pop() || 'Untitled',
            kind: kind === 'resume' ? 'resume' : 'cover letter',
            document: turn.text,
            styleName: turn.style?.name ?? STYLE_FILE,
            styleKind:
                turn.style?.name === TEMPLATE_FILE
                    ? 'an advanced style: a pandoc template written in typst'
                    : 'typst',
            style: turn.style?.text ?? "None: it couldn't be read, so it can't be edited.",
            checks: checksPrompt(validation, kind === 'resume' ? 'resume' : 'cover-letter'),
            journal,
            master: master ?? 'None.',
            listing: listing ?? 'None: this document is not linked to an application.',
            folder: folderText(task.folderTools && root ? root.inside : null),
        })
        const first = [
            context,
            historyPrompt && fillPrompt(historyPrompt, { transcript: history }),
            turn.undid && UNDID_NOTE,
            turn.rejected && REJECTED_NOTES[turn.rejected],
            userTurn(turn.message),
            turn.shorten && shortenPrompt(validation.maxPages),
            // After the message, which says what the user asked for in their words.
            build?.prompt,
        ]
        const key = chatKeyOf(parseFrontMatter(turn.text).id)
        // A carried-on chat's history already holds its undo notes, so the first message adds none.
        const log = new ChatLog('resume', key, options.history)
        const chat = new Chat(
            sessionId,
            path,
            emit,
            turn.text,
            turn.style ?? null,
            log,
            build?.job ?? null,
        )
        started.chat = chat
        return {
            conversation: chat,
            key,
            task,
            begin: () =>
                chat.send(joinTurn(first), turn.message, turn.text, turn.style ?? null, {
                    shorten: turn.shorten,
                }),
        }
    })
}

export async function SendResumeChatMessage(sessionId: string, raw: ResumeChatTurn): Promise<void> {
    const chat = chats.get(sessionId)
    const turn = turnOf(raw)
    if (!turn.shorten) return chat.turn(turn, null)
    // Read only for a shortening request, so an ordinary message goes at once.
    const settings = (await GetUser()).resumeValidation
    chat.turn(turn, documentValidationSettings(settings, turn.text).maxPages)
}

/** Stops the reply by ending the session; the renderer carries the chat on in a new one. */
export function StopResumeChat(sessionId: string): Promise<void> {
    chats.stop(sessionId)
    return Promise.resolve()
}
