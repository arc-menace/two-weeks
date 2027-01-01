// The "interview me" session on a journal item, new or saved: one AiSession per
// interview, keyed by an id the renderer chooses. What differs by kind of item
// (its prompts, fields and form) comes from its InterviewKindSpec. The model fills
// in a working copy of the item as it goes (interviewUpdate.ts), and the user can
// edit it between turns. Each interview keeps its transcript, working copy
// included, on disk (interviewTranscripts.ts), so a new session can pick it up
// after the page is left or the app crashes. Main keeps the raw stream and passes
// the renderer only InterviewEvents — visible text, turn boundaries, the working
// copy, token counts and errors.
import type { AiUsage } from './provider'
import { addUsage } from './providers'
import { prepareAiTask, type AiTask, type AiTaskTurnEnd } from './aiTask'
import { AiConversation, AiConversations, FixUps } from './aiConversation'
import { joinTurn, userTurn, type AiTurnText } from './aiTrace'
import { fillPrompt, fillTurn, readPrompt } from './prompts'
import {
    applyUpdateBlock,
    applyUserEdit,
    editedView,
    modelViewOf,
    updateClose,
    updateOpen,
} from './interviewUpdate'
import type { InterviewKindSpec } from './interviewKind'
import { JOB_INTERVIEW } from './jobInterview'
import { OUTSIDE_WORK_INTERVIEW } from './outsideWorkInterview'
import { AWARD_INTERVIEW, EDUCATION_INTERVIEW } from './itemInterviews'
import { TaggedBlockFilter } from './taggedBlocks'
import { AppError } from '../handlers/shared'
import type { Message } from '../../i18n'
import { GetAllEducation } from '../handlers/educationHandler'
import { GetAllCertifications } from '../handlers/certificationHandler'
import { GetAllAwards } from '../handlers/awardHandler'
import { GetStandaloneJournalEntries } from '../handlers/journalEntryHandler'
import { GetAllSkills } from '../handlers/skillHandler'
import { interviewBackgroundOf } from './interviewBackground'
import {
    deleteTranscript,
    doneTranscriptsFor,
    isTarget,
    isTranscriptId,
    isUuid,
    openTranscriptFor,
    purgeTranscripts,
    readTranscript,
    writeTranscript,
    type InterviewTranscript,
} from './interviewTranscripts'
import {
    INTERVIEW_KINDS,
    isAiEffort,
    sameInterviewTarget,
    MAX_INTERVIEW_MESSAGE_LENGTH,
    SUBJECT_KEY,
    type InterviewEditResult,
    type InterviewForm,
    type InterviewEvent,
    type InterviewEventBody,
    type InterviewKind,
    type InterviewStartOptions,
    type InterviewSubject,
    type InterviewTarget,
    type InterviewTranscriptMessage,
    type InterviewWorkingCopy,
    type SavedInterview,
    transcriptText,
} from '../../shared/ai'
import { aiPromptTask } from '../../shared/aiPrompts'
import { monthOf } from '../../shared/journal'
import { nowDate, nowIso } from '../../db/clock'
import { bucket, INTERVIEW_ANSWERS } from '../telemetry/events'
import { track } from '../telemetry/telemetry'

const KINDS: Record<InterviewKind, InterviewKindSpec<InterviewSubject>> = {
    job: JOB_INTERVIEW,
    outsideWork: OUTSIDE_WORK_INTERVIEW,
    education: EDUCATION_INTERVIEW,
    award: AWARD_INTERVIEW,
}

/** Whether a target starts from what is saved: a saved item, or a section, which always is. */
const isSaved = (target: InterviewTarget) => target.id !== null || !!KINDS[target.kind].section

/** Earlier interviews on an item are sent newest first, up to this many characters. */
const MAX_EARLIER_TEXT = 40_000
/** Settings' "Delete old conversations" removes interviews and chats idle this long. */
export const INTERVIEW_PURGE_DAYS = 30

export type InterviewEmitter = (event: InterviewEvent) => void

/** The interview's state for the reply in progress; it starts fresh with each reply. */
type InterviewReply = {
    /** The opening reply, before the user has said anything: it may not change the draft. */
    opening: boolean
    /** Fix-ups for this reply's failed changes. */
    fixUps: FixUps
    /** The renderer was told a hidden update block is being written; text or a working copy ends that. */
    updating: boolean
    /** Why changes this turn were skipped, for the fix-up message. */
    turnErrors: string[]
    /** What the user saw of the reply. */
    visible: string
    /** Separates hidden update blocks from visible text; one per reply, so no half block outlives it. */
    filter: TaggedBlockFilter
}

const HELD_BACK_NOTE =
    'The changes to the draft in your first message were not applied: the draft only ' +
    'changes once the user has answered. Send them again if they still hold.'

class Interview extends AiConversation<InterviewReply> {
    /** Notes for the model, prepended to the next message the user sends. */
    private nextNotes: string[] = []
    /** False once the transcript is finished or deleted: nothing more is written. */
    private recording = true
    /** Tokens from this interview's earlier sessions. */
    private earlierUsage: AiUsage | null
    protected traceFilters(reply: InterviewReply) {
        return [reply.filter]
    }

    constructor(
        readonly id: string,
        private emitEvent: InterviewEmitter,
        readonly transcript: InterviewTranscript & { workingCopy: InterviewWorkingCopy },
        private spec: InterviewKindSpec<InterviewSubject>,
        /** user-edits.md, prepended to the next message after the user edits the draft. */
        private editsPrompt: string,
    ) {
        super()
        this.earlierUsage = transcript.usage
    }

    async open(task: AiTask, onGone?: () => void) {
        await super.open(task, onGone)
        this.emitWorkingCopy([])
    }

    /** `logged` is what the transcript keeps of it; the opening keeps nothing. */
    send(text: string | AiTurnText, logged: InterviewTranscriptMessage | null) {
        this.beginReply('errors.ai.interview.ended', {
            opening: logged === null,
            fixUps: new FixUps(),
            updating: false,
            turnErrors: [],
            visible: '',
            filter: new TaggedBlockFilter(
                updateOpen(this.spec.update),
                updateClose(this.spec.update),
            ),
        })
        const notes = [...this.nextNotes, this.takeUserEdits()].filter(Boolean)
        this.nextNotes = []
        if (logged) this.transcript.messages.push(logged)
        if (logged || notes.length) this.save()
        this.sendTurn(joinTurn([...notes, text]))
    }

    /** The note about the user's edits since the model last heard, or ''. */
    private takeUserEdits() {
        const keys = this.transcript.userEdits
        if (!keys.length) return ''
        this.transcript.userEdits = []
        return fillPrompt(this.editsPrompt, {
            edits: JSON.stringify(
                editedView(this.spec.update, this.transcript.workingCopy, keys),
                null,
                2,
            ),
        })
    }

    /** Stops without writing again, for a transcript that is finished or deleted. */
    close() {
        this.recording = false
        this.stop()
    }

    save() {
        if (!this.recording) return
        writeTranscript(this.transcript).catch((err: unknown) =>
            console.warn('[interview] transcript not saved:', err),
        )
    }

    emitWorkingCopy(changed: string[]) {
        if (this.reply) this.reply.updating = false
        this.emit({ type: 'workingCopy', workingCopy: this.transcript.workingCopy, changed })
    }

    /** Every session's tokens so far, or null if none were reported. */
    private totalUsage() {
        const now = this.sessionUsage()
        return now ? addUsage(this.earlierUsage, now) : this.earlierUsage
    }

    protected onUsage() {
        const usage = this.totalUsage()
        if (usage) this.emit({ type: 'usage', usage })
    }

    /** Moves the reply shown so far, and its tokens, into the transcript. */
    private keepVisibleTurn(reply: InterviewReply, usage: AiUsage | null) {
        const text = reply.visible.trim()
        reply.visible = ''
        this.transcript.usage = this.totalUsage()
        if (text)
            this.transcript.messages.push({ role: 'assistant', text, ...(usage && { usage }) })
    }

    private emit(body: InterviewEventBody) {
        this.emitEvent({ ...body, sessionId: this.id })
    }

    private emitText(reply: InterviewReply, text: string) {
        if (!text) return
        reply.updating = false
        reply.visible += text
        this.emit({ type: 'text', text })
    }

    /**
     * Streams what the user may see, applies each update block as it closes, and
     * says when one is being written. Text or a new working copy ends that.
     */
    protected onText(text: string) {
        const reply = this.reply
        // Text outside a reply has no reply to show it in.
        if (!reply) return
        this.emitText(reply, reply.filter.push(text))
        for (const body of reply.filter.takeBlocks()) {
            if (!reply.opening) this.applyBlock(reply, body)
            else if (!this.nextNotes.includes(HELD_BACK_NOTE)) this.nextNotes.push(HELD_BACK_NOTE)
        }
        if (reply.filter.inBlock && !reply.opening) this.markUpdating(reply)
    }

    private applyBlock(reply: InterviewReply, body: string) {
        const { copy, changed, errors } = applyUpdateBlock(
            this.spec.update,
            this.transcript.workingCopy,
            body,
        )
        reply.turnErrors.push(...errors)
        if (!changed.length) return
        this.transcript.workingCopy = copy
        // The model has now seen them; its own changes are its own.
        this.transcript.userEdits = this.transcript.userEdits.filter((k) => !changed.includes(k))
        this.save()
        this.emitWorkingCopy(changed)
    }

    private markUpdating(reply: InterviewReply) {
        if (reply.updating) return
        reply.updating = true
        this.emit({ type: 'updating' })
    }

    protected onTurnEnd(end: AiTaskTurnEnd) {
        const reply = this.reply
        if (!reply) return
        const open = updateOpen(this.spec.update)
        const close = updateClose(this.spec.update)
        if (reply.filter.inBlock && !reply.opening) {
            reply.turnErrors.push(`An update block has no closing ${close} tag.`)
        }
        this.emitText(reply, reply.filter.flush())
        if (end.noCanary) {
            // With a reply to carry on from, the next answer does so in a fresh session (JRN-AI-20).
            const carryOn = this.transcript.messages.some((m) => m.role === 'assistant')
            return this.emit({
                type: 'error',
                message: {
                    key: carryOn
                        ? 'errors.ai.interview.noCanaryCarryOn'
                        : 'errors.ai.interview.noCanaryStartOver',
                },
            })
        }
        if (end.error !== null) {
            this.emit({ type: 'error', message: end.error, ...(end.signIn && { signIn: true }) })
            return this.finishTurn(reply)
        }
        if (!reply.turnErrors.length) return this.finishTurn(reply)
        const errors = reply.turnErrors.join(' ')
        const fixing = this.sendFixUp(reply.fixUps, () => {
            reply.turnErrors = []
            // Stays busy: to the user this is still the same reply.
            this.markUpdating(reply)
            return (
                `The app could not apply some of your changes to the draft; any others were applied. ` +
                `${errors} Reply with only a ${open}...${close} ` +
                `block holding the corrected changes.`
            )
        })
        if (fixing) return
        // The errors are what the model was told, so they stay English
        this.emit({
            type: 'error',
            message: { key: 'errors.ai.interview.changesFailed', params: { errors } },
        })
        this.finishTurn(reply)
    }

    private finishTurn(reply: InterviewReply) {
        const usage = this.endReply()
        this.keepVisibleTurn(reply, usage)
        this.save()
        this.emit({ type: 'turnEnd', ...(usage && { usage }) })
    }

    protected onExit(error: Message | null, signIn?: true) {
        const reply = this.reply
        const usage = this.replyUsage()
        if (reply && (reply.visible.trim() || usage)) {
            this.keepVisibleTurn(reply, usage)
            this.save()
        }
        if (error) this.emit({ type: 'error', message: error, ...(signIn && { signIn }) })
        this.emit({ type: 'ended' })
    }
}

const interviews = new AiConversations<Interview>({
    invalidId: 'errors.ai.interview.invalidId',
    ended: 'errors.ai.interview.ended',
})

const liveFor = (transcriptId: string) =>
    interviews.all().filter((s) => s.transcript.id === transcriptId)

/**
 * The renderer's target, re-checked: IPC payloads are not trusted. Its kind's spec checks
 * an item's id; a section's is always null.
 */
function targetOf(raw: unknown): InterviewTarget {
    const t = typeof raw === 'object' && raw !== null ? (raw as Partial<InterviewTarget>) : {}
    if (!INTERVIEW_KINDS.includes(t.kind!) || (t.id !== null && typeof t.id !== 'string')) {
        throw new AppError('errors.ai.interview.invalidId')
    }
    if (KINDS[t.kind!].section && t.id !== null) throw new AppError('errors.ai.interview.invalidId')
    return { kind: t.kind!, id: t.id }
}

/** Earlier finished interviews on an item, as text for the opening. */
async function earlierText(target: InterviewTarget) {
    let text = ''
    for (const transcript of await doneTranscriptsFor(target)) {
        const next = `Interview from ${transcript.updatedAt.slice(0, 10)}:\n\n${transcriptText(transcript.messages)}`
        if (text && text.length + next.length > MAX_EARLIER_TEXT) break
        text += (text ? '\n\n---\n\n' : '') + next.slice(0, MAX_EARLIER_TEXT)
    }
    return text || 'None.'
}

/**
 * A fresh start replaces the target's open transcript. On a saved item or a section one
 * with any answer in it becomes history; anything else is dropped.
 */
async function retireOpenTranscripts(target: InterviewTarget) {
    for (;;) {
        const open = await openTranscriptFor(target)
        if (!open) return
        for (const live of liveFor(open.id)) live.close()
        if (isSaved(target) && open.messages.some((m) => m.role === 'user')) {
            await writeTranscript({ ...open, state: 'done' })
        } else {
            await deleteTranscript(open.id)
        }
    }
}

/** The transcript a start writes to: a new one, or the open one it resumes. */
async function transcriptFor(
    sessionId: string,
    options: InterviewStartOptions,
    target: InterviewTarget,
    draft: InterviewForm | null,
): Promise<InterviewTranscript> {
    const id = options.transcriptId ?? sessionId
    if (!isTranscriptId(id)) throw new AppError('errors.ai.interview.invalidId')
    if (options.resume) {
        const open = await readTranscript(id)
        if (
            open?.state !== 'open' ||
            !sameInterviewTarget(open.target, target) ||
            liveFor(id).length
        ) {
            throw new AppError('errors.ai.interview.cantContinue')
        }
        // Its draft stays what main last saw of the form, for takeForm to compare.
        return open
    }
    if (await readTranscript(id)) throw new AppError('errors.ai.interview.invalidId')
    await retireOpenTranscripts(target)
    const now = nowIso()
    return {
        version: 3,
        id,
        target,
        state: 'open',
        startedAt: now,
        updatedAt: now,
        draft,
        messages: [],
        workingCopy: null,
        startCopy: null,
        userEdits: [],
        usage: null,
    }
}

function messageText(text: unknown) {
    if (typeof text !== 'string' || !text.trim()) {
        throw new AppError('errors.ai.interview.messageEmpty')
    }
    if (text.length > MAX_INTERVIEW_MESSAGE_LENGTH) {
        throw new AppError('errors.ai.interview.messageTooLong')
    }
    return text
}

export function StartInterview(
    sessionId: string,
    options: InterviewStartOptions,
    emit: InterviewEmitter,
): Promise<void> {
    return interviews.start(sessionId, async () => {
        if (!isAiEffort(options?.effort)) throw new AppError('errors.ai.interview.unknownEffort')
        const target = targetOf(options.target)
        const spec = KINDS[target.kind]
        const reviewing = isSaved(target)
        const resume = options.resume
        const resumeText = resume ? messageText(resume.message) : null
        const promptDir = aiPromptTask(spec.task).folder

        const task = await prepareAiTask(spec.task, {
            pick: { model: options.model, effort: options.effort },
            skipPromptParts: spec.skipPromptParts(reviewing),
        })
        const [
            opening,
            startPrompt,
            resumePrompt,
            editsPrompt,
            saved,
            education,
            certifications,
            awards,
            standaloneEntries,
            skills,
        ] = await Promise.all([
            readPrompt(promptDir, reviewing ? 'opening-review.md' : 'opening.md'),
            // A resumed opening carries on instead, so it never asks for a greeting.
            resume ? null : readPrompt(promptDir, reviewing ? 'start-review.md' : 'start.md'),
            resume ? readPrompt(promptDir, 'resume.md') : null,
            readPrompt(promptDir, 'user-edits.md'),
            reviewing ? spec.savedCopy(target.id) : null,
            GetAllEducation(),
            GetAllCertifications(),
            GetAllAwards(),
            GetStandaloneJournalEntries(),
            GetAllSkills(),
        ])
        const draft = reviewing ? null : spec.form!.draftOf(options.draft)
        // In turn: retiring the item's open transcript makes it one of the earlier ones.
        const transcript = await transcriptFor(sessionId, options, target, draft)
        const earlier = reviewing ? await earlierText(target) : null

        const workingCopy = transcript.workingCopy ?? saved ?? spec.form!.copyOfDraft(draft!)
        const session = new Interview(
            sessionId,
            emit,
            // One already under way keeps what it has: today's rows aren't what it started from.
            {
                ...transcript,
                workingCopy,
                startCopy: transcript.workingCopy ? transcript.startCopy : saved,
            },
            spec,
            editsPrompt,
        )
        if (draft) spec.form!.takeForm(session.transcript, draft)
        const openingText = fillPrompt(opening, {
            draft: JSON.stringify(modelViewOf(session.transcript.workingCopy), null, 2),
            background: JSON.stringify(
                interviewBackgroundOf(
                    task.user,
                    education,
                    certifications,
                    awards,
                    standaloneEntries,
                    skills,
                    target,
                ),
                null,
                2,
            ),
            today: monthOf(nowDate()),
            userName: task.user.firstName?.trim() || 'the user',
            ...(earlier !== null && { earlier }),
        })
        const begin = () => {
            if (!resumePrompt || resumeText === null) {
                return session.send(`${openingText}\n\n${startPrompt}`, null)
            }
            session.send(
                joinTurn([
                    openingText,
                    fillTurn(resumePrompt, {
                        transcript: transcriptText(transcript.messages),
                        next: userTurn(resumeText),
                    }),
                ]),
                { role: 'user', text: resumeText.trim() },
            )
        }
        return { conversation: session, task, begin }
    })
}

/** `draft` is the new item's form as it is now, kept with the transcript. */
// eslint-disable-next-line @typescript-eslint/require-await -- async so a refused id or message rejects instead of throwing
export async function SendInterviewMessage(
    sessionId: string,
    text: string,
    draft?: InterviewForm,
): Promise<void> {
    const session = interviews.get(sessionId)
    const message = messageText(text)
    const target = session.transcript.target
    const form = KINDS[target.kind].form
    if (draft !== undefined && target.id === null && form) {
        if (form.takeForm(session.transcript, draft)) session.emitWorkingCopy([])
    }
    session.send(userTurn(message), { role: 'user', text: message.trim() })
}

/** The open interview on a saved item, or on the new item's form when its id is null. */
export async function GetOpenInterview(target: unknown): Promise<SavedInterview | null> {
    if (!isTarget(target)) return null
    const open = await openTranscriptFor(target)
    return (
        open && {
            id: open.id,
            draft: open.draft,
            messages: open.messages,
            workingCopy: open.workingCopy,
            startCopy: open.startCopy,
            usage: open.usage,
        }
    )
}

/** A short chat note for an edit, from the copy before and after it. */
function editNote(
    subjectNote: string,
    before: InterviewWorkingCopy<unknown>,
    after: InterviewWorkingCopy<unknown>,
    key: string,
    op: string,
) {
    if (key === SUBJECT_KEY) return subjectNote
    const title = (
        after.entries.find((e) => e.ref === key) ?? before.entries.find((e) => e.ref === key)
    )?.title
    const verb = op === 'remove' ? 'removed' : op === 'keep' ? 'kept' : 'edited'
    return `You ${verb} “${title ?? key}”`
}

/** An open interview's transcript, running or paused, for the user to change between turns. */
async function editableTranscript(transcriptId: unknown) {
    if (!isTranscriptId(transcriptId)) throw new AppError('errors.ai.interview.invalidId')
    const live = liveFor(transcriptId)[0]
    if (live?.busy) throw new AppError('errors.ai.interview.busy')
    const transcript = live?.transcript ?? (await readTranscript(transcriptId))
    if (transcript?.state !== 'open' || !transcript.workingCopy) {
        throw new AppError('errors.ai.interview.cantEdit')
    }
    const save = async () => (live ? live.save() : writeTranscript(transcript))
    return {
        transcript: transcript as InterviewTranscript & { workingCopy: InterviewWorkingCopy },
        spec: KINDS[transcript.target.kind],
        save,
    }
}

/**
 * The user's edit to an open interview's working copy, running or paused. Refused
 * while the model has the turn.
 */
export async function EditInterview(
    transcriptId: unknown,
    edit: unknown,
): Promise<InterviewEditResult> {
    const { transcript, spec, save } = await editableTranscript(transcriptId)
    const before = transcript.workingCopy
    const out = applyUserEdit(spec.update, before, edit)
    // The reason is worded for the model's update blocks too, so it stays English
    if ('error' in out) {
        throw new AppError('errors.ai.interview.editRefused', { reason: out.error })
    }
    transcript.workingCopy = out.copy
    if (!transcript.userEdits.includes(out.key)) transcript.userEdits.push(out.key)
    const note = editNote(
        spec.subjectEditNote,
        before,
        out.copy,
        out.key,
        (edit as { op: string }).op,
    )
    transcript.messages.push({ role: 'note', text: note })
    await save()
    return { workingCopy: out.copy, note }
}

/** Shown again, the dialog sends the form; only a sync that edits gets a chat note. */
export async function SyncInterviewForm(
    transcriptId: unknown,
    draft: unknown,
): Promise<InterviewEditResult | null> {
    const { transcript, spec, save } = await editableTranscript(transcriptId)
    // No write for a mere draft change: the next message keeps the draft anyway.
    const form = spec.form
    if (transcript.target.id !== null || !form?.takeForm(transcript, draft)) return null
    const note = form.note(transcript.workingCopy)
    transcript.messages.push({ role: 'note', text: note })
    await save()
    return { workingCopy: transcript.workingCopy, note }
}

/**
 * On Save: the transcript becomes history for the item it was saved to, or for its section,
 * whose `itemId` is null.
 */
export async function FinishInterview(transcriptId: unknown, itemId: unknown) {
    if (!isTranscriptId(transcriptId) || (itemId !== null && !isUuid(itemId))) {
        throw new AppError('errors.ai.interview.invalidId')
    }
    for (const live of liveFor(transcriptId)) live.close()
    const transcript = await readTranscript(transcriptId)
    // A section's interview belongs to no item, and an item's must name one.
    if (transcript && (itemId === null) !== !!KINDS[transcript.target.kind].section) {
        throw new AppError('errors.ai.interview.invalidId')
    }
    if (transcript) {
        await writeTranscript({
            ...transcript,
            state: 'done',
            target: { ...transcript.target, id: itemId },
        })
        trackInterviewEnded(transcript, 'saved')
    }
}

/** On Discard: the conversation is thrown away. */
export async function DeleteInterview(transcriptId: unknown) {
    if (!isTranscriptId(transcriptId)) return
    for (const live of liveFor(transcriptId)) live.close()
    const transcript = await readTranscript(transcriptId)
    await deleteTranscript(transcriptId)
    if (transcript) trackInterviewEnded(transcript, 'discarded')
}

function trackInterviewEnded(transcript: InterviewTranscript, outcome: 'saved' | 'discarded') {
    const answers = transcript.messages.filter((m) => m.role === 'user').length
    track('interview ended', {
        kind: transcript.target.kind,
        outcome,
        answers: bucket(answers, INTERVIEW_ANSWERS) ?? '0',
    })
}

/** Deletes transcripts idle for 30 days, except running ones. Returns how many went. */
export function PurgeInterviews(): Promise<number> {
    const live = new Set(interviews.all().map((s) => s.transcript.id))
    return purgeTranscripts(INTERVIEW_PURGE_DAYS, live)
}

export function StopInterview(sessionId: string): Promise<void> {
    interviews.stop(sessionId)
    return Promise.resolve()
}
