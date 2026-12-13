// Question chat sessions (sc-429); <count> blocks stand in for a tool since providers run tool-less.
import { prepareAiTask, type AiTaskTurnEnd } from './aiTask'
import { AiConversation, AiConversations, FixUps, liveUserChats } from './aiConversation'
import { joinTurn, userTurn, type AiTurnText } from './aiTrace'
import { fillPrompt, readPrompt } from './prompts'
import { TaggedBlockFilter } from './taggedBlocks'
import { historyText, journalText, listingText } from './chatContext'
import { ChatLog } from './chatTranscripts'
import { AppError } from '../handlers/shared'
import { formatNumber, type Message } from '../../i18n'
import { GetApplicationTracker } from '../handlers/applicationTrackerHandler'
import { GetApplicationQuestion } from '../handlers/applicationQuestionHandler'
import { GetCompany } from '../handlers/companyHandler'
import {
    characterCount,
    charactersOver,
    isValidCharacterLimit,
    MAX_ANSWER_LENGTH,
    MAX_QUESTION_LENGTH,
} from '../../shared/applicationQuestion'
import { companyProfileForPrompt } from '../../shared/companyProfile'
import { type ChatStarted, MAX_RESUME_CHAT_MESSAGE_LENGTH, undoNote } from '../../shared/resumeChat'
import type {
    QuestionChatEvent,
    QuestionChatEventBody,
    QuestionChatStartOptions,
    QuestionChatTurn,
} from '../../shared/questionChat'
import type { ApplicationTracker } from '../../models'
import { nowIso } from '../../db/clock'

const PROMPT_DIR = 'question-chat'
export const ANSWER_OPEN = '<answer>'
export const ANSWER_CLOSE = '</answer>'
export const COUNT_OPEN = '<count>'
export const COUNT_CLOSE = '</count>'
/** Count rounds one reply may take, so a model that keeps counting can't loop forever. */
const MAX_COUNT_ROUNDS = 4
/** Times an answer over the limit is sent back to shorten. */
const MAX_SHORTEN_ATTEMPTS = 2
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type QuestionChatEmitter = (event: QuestionChatEvent) => void

const UNDID_NOTE = 'The user undid the answer your last reply wrote: they did not want that change.'

const answerBlock = (text: string) => `<answer_now>\n${text}\n</answer_now>`

/** A block's text without the line breaks right inside its tags, which are the tags' own. */
export function blockText(body: string) {
    return body.replace(/^\r?\n/, '').replace(/\r?\n$/, '')
}

/** How the model is told the limit, in the opening and whenever it changes. */
export function limitText(limit: number | null) {
    return limit === null
        ? 'The application sets no character limit.'
        : `The application allows at most ${limit} characters, spaces and line breaks included.`
}

/** One count block's result, as the model reads it. */
export function countLine(text: string, limit: number | null, index: number) {
    const count = characterCount(text)
    const over = charactersOver(text, limit)
    const against =
        limit === null
            ? 'there is no limit'
            : over
              ? `${over} over the limit of ${limit}`
              : `${limit - count} under the limit of ${limit}`
    return `Count ${index + 1}: ${count} characters, ${against}.`
}

/** The chat's state for the reply in progress; it starts fresh with each reply. */
type ChatReply = {
    /** Separates hidden answer blocks from visible text; one per reply, so no half block outlives it. */
    answerFilter: TaggedBlockFilter
    // Runs on the first filter's output, so neither kind of block reaches the chat.
    countFilter: TaggedBlockFilter
    /** The renderer was told a hidden block is being written; text or an applied answer ends that. */
    editing: boolean
    /** Fix-ups for blocks that couldn't be read. */
    fixUps: FixUps
    countRounds: number
    /** Fix-ups for an answer over the limit. */
    shortens: FixUps
    /** The answer changed since the reply started, so it is checked against the limit. */
    answered: boolean
    /** Why blocks this turn couldn't be read, for the fix-up message. */
    turnErrors: string[]
    /** Count blocks this turn, answered in the next hidden turn. */
    counts: string[]
}

class Chat extends AiConversation<ChatReply> {
    protected traceFilters(reply: ChatReply) {
        return [reply.answerFilter, reply.countFilter]
    }

    constructor(
        readonly id: string,
        private emitEvent: QuestionChatEmitter,
        /** The answer as the model last knew it, its own blocks applied. */
        private text: string,
        private question: string,
        private limit: number | null,
        /** What the user saw, saved under the question's id. */
        private log: ChatLog,
    ) {
        super()
    }

    /** The user's message, behind what changed in the question or answer since the model last saw them. */
    turn(turn: QuestionChatTurn) {
        const notes: string[] = []
        if (turn.undid) notes.push(UNDID_NOTE)
        if (turn.question !== this.question) {
            notes.push(`The question now reads:\n\n<question>\n${turn.question}\n</question>`)
        }
        if (turn.characterLimit !== this.limit) notes.push(limitText(turn.characterLimit))
        if (turn.text !== this.text) {
            notes.push(
                `${turn.undid ? 'The answer now reads:' : 'The user has edited the answer since your last reply. It now reads:'}\n\n${answerBlock(turn.text)}`,
            )
        }
        this.question = turn.question
        this.limit = turn.characterLimit
        this.send(
            joinTurn([...notes, userTurn(turn.message)]),
            turn.message,
            turn.text,
            turn.undid ? undoNote() : undefined,
        )
    }

    /** `message` is the user's own part of `prompt`; `note` is the undo line the user saw before it. */
    send(prompt: AiTurnText, message: string, text: string, note?: string) {
        this.beginReply('errors.ai.questionChat.ended', {
            answerFilter: new TaggedBlockFilter(ANSWER_OPEN, ANSWER_CLOSE),
            countFilter: new TaggedBlockFilter(COUNT_OPEN, COUNT_CLOSE),
            editing: false,
            fixUps: new FixUps(),
            countRounds: 0,
            shortens: new FixUps(MAX_SHORTEN_ATTEMPTS),
            answered: false,
            turnErrors: [],
            counts: [],
        })
        this.log.user(message, note)
        this.text = text
        this.sendTurn(prompt)
    }

    /** A hidden turn of the reply in progress, which starts its errors and counts afresh. */
    private nextTurn(reply: ChatReply, prompt: string) {
        reply.turnErrors = []
        reply.counts = []
        return prompt
    }

    private emit(body: QuestionChatEventBody) {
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

    protected onText(text: string) {
        const reply = this.reply
        // Text outside a reply has no reply to show it in.
        if (!reply) return
        this.emitText(reply, reply.countFilter.push(reply.answerFilter.push(text)))
        this.applyBlocks(reply)
        if (reply.answerFilter.inBlock || reply.countFilter.inBlock) this.markEditing(reply)
    }

    private applyBlocks(reply: ChatReply) {
        for (const body of reply.answerFilter.takeBlocks()) this.applyAnswer(reply, blockText(body))
        for (const body of reply.countFilter.takeBlocks()) reply.counts.push(blockText(body))
    }

    private applyAnswer(reply: ChatReply, text: string) {
        if (text.length > MAX_ANSWER_LENGTH) {
            reply.turnErrors.push(
                `The answer is longer than the app allows (${MAX_ANSWER_LENGTH}).`,
            )
            return
        }
        reply.answered = true
        if (text === this.text) return
        this.text = text
        reply.editing = false
        this.emit({ type: 'document', text })
    }

    private markEditing(reply: ChatReply) {
        if (reply.editing) return
        reply.editing = true
        this.emit({ type: 'editing' })
    }

    protected onTurnEnd(end: AiTaskTurnEnd) {
        const reply = this.reply
        if (!reply) return
        if (reply.answerFilter.inBlock) {
            reply.turnErrors.push(`An answer block has no closing ${ANSWER_CLOSE} tag.`)
        }
        const held = reply.countFilter.push(reply.answerFilter.flush())
        this.applyBlocks(reply)
        if (reply.countFilter.inBlock) {
            reply.turnErrors.push(`A count block has no closing ${COUNT_CLOSE} tag.`)
        }
        this.emitText(reply, held + reply.countFilter.flush())
        if (end.noCanary) {
            // The session ends, and the next message carries the chat on in a fresh one.
            return this.emit({ type: 'error', message: { key: 'errors.ai.questionChat.noCanary' } })
        }
        if (end.error !== null) {
            this.emit({ type: 'error', message: end.error, ...(end.signIn && { signIn: true }) })
            return this.finishTurn()
        }
        if (reply.turnErrors.length) {
            const errors = reply.turnErrors.join(' ')
            const fixing = this.sendFixUp(reply.fixUps, () => {
                this.markEditing(reply)
                return this.nextTurn(
                    reply,
                    `The app could not read some of your blocks. ${errors}\n\nSend them again, corrected.`,
                )
            })
            if (fixing) return
            // The errors are what the model was told, so they stay English
            this.emit({
                type: 'error',
                message: { key: 'errors.ai.questionChat.answerNotSet', params: { errors } },
            })
            return this.finishTurn()
        }
        // Past the extra round below, further counts are dropped so the reply can't loop.
        if (reply.counts.length && reply.countRounds <= MAX_COUNT_ROUNDS) {
            if (reply.countRounds++ < MAX_COUNT_ROUNDS) {
                // Stays busy: to the user this is still the same reply.
                this.emit({ type: 'checking' })
                const lines = reply.counts.map((text, i) => countLine(text, this.limit, i))
                return this.sendTurn(
                    this.nextTurn(reply, `${lines.join('\n')}\n\nCarry on with your reply.`),
                )
            }
            // Out of counts: one more turn to finish, so the reply doesn't end on a count block.
            this.markEditing(reply)
            return this.sendTurn(
                this.nextTurn(
                    reply,
                    'The app counts only a few drafts per reply. Send your answer now, or tell the user why not.',
                ),
            )
        }
        return this.checkThenFinish(reply)
    }

    /** Sends an answer over the limit back to be shortened, unseen by the user. */
    private checkThenFinish(reply: ChatReply) {
        const over = reply.answered ? charactersOver(this.text, this.limit) : 0
        if (!over) return this.finishTurn()
        reply.answered = false
        const count = characterCount(this.text)
        const fixing = this.sendFixUp(reply.shortens, () => {
            this.markEditing(reply)
            return this.nextTurn(
                reply,
                `The answer you sent is ${count} characters, ${over} over the limit of ${this.limit}. ` +
                    'Shorten it while keeping what the user asked for, and send the whole answer again ' +
                    'in an answer block. Count it first if you need to.',
            )
        })
        if (fixing) return
        this.emit({
            type: 'error',
            message: {
                key: 'errors.ai.questionChat.overLimit',
                params: {
                    count: formatNumber(count),
                    over: formatNumber(over),
                    limit: formatNumber(this.limit ?? 0),
                },
            },
        })
        this.finishTurn()
    }

    private finishTurn() {
        const usage = this.endReply()
        this.log.save()
        this.emit({ type: 'turnEnd', ...(usage && { usage }) })
    }

    protected onExit(error: Message | null, signIn?: true) {
        this.log.save()
        this.log.close()
        if (error) this.emit({ type: 'error', message: error, ...(signIn && { signIn }) })
        this.emit({ type: 'ended' })
    }
}

const chats = new AiConversations<Chat>(
    { invalidId: 'errors.ai.questionChat.invalidId', ended: 'errors.ai.questionChat.ended' },
    { userChat: true },
)

/** The chat running on this question, for features that add to it. */
export function findQuestionChat(questionId: string) {
    return chats.find(questionId)
}

/** The renderer's turn, re-checked: IPC payloads are not trusted. */
function turnOf(raw: unknown): QuestionChatTurn {
    const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
    const message = r.message
    if (typeof message !== 'string' || !message.trim()) {
        throw new AppError('errors.ai.questionChat.messageEmpty')
    }
    if (message.length > MAX_RESUME_CHAT_MESSAGE_LENGTH) {
        throw new AppError('errors.ai.questionChat.messageTooLong')
    }
    if (typeof r.text !== 'string' || r.text.length > MAX_ANSWER_LENGTH) {
        throw new AppError('errors.ai.questionChat.answerTooLong')
    }
    if (typeof r.question !== 'string' || r.question.length > MAX_QUESTION_LENGTH) {
        throw new AppError('errors.ai.questionChat.questionTooLong')
    }
    const limit = r.characterLimit ?? null
    if (limit !== null && !isValidCharacterLimit(limit))
        throw new AppError('errors.ai.questionChat.invalidLimit')
    return {
        message: message.trim(),
        text: r.text,
        undid: r.undid === true,
        question: r.question,
        characterLimit: limit,
    }
}

/** The company the job is for, and the agency that listed it when there is one. */
async function companyText(tracker: ApplicationTracker | null) {
    const { company: companyRef, hirer: hirerRef } = tracker?.jobListing ?? {}
    // A tracker carries only names; the prompt wants the profile.
    const [company, hirer] = await Promise.all([
        companyRef ? GetCompany(companyRef.id) : null,
        hirerRef ? GetCompany(hirerRef.id) : null,
    ])
    const parts = [
        company && companyProfileForPrompt(company),
        hirer &&
            hirer.id !== company?.id &&
            `Listed by the agency: ${companyProfileForPrompt(hirer)}`,
    ].filter(Boolean)
    return parts.length ? parts.join('\n\n') : 'Nothing: the listing names no company.'
}

/**
 * Starts a chat with its first message. A stopped chat's `history` carries it on. A chat
 * already running on the same question is stopped: one session per question.
 */
export async function StartQuestionChat(
    sessionId: string,
    options: QuestionChatStartOptions,
    emit: QuestionChatEmitter,
): Promise<ChatStarted> {
    await chats.start(sessionId, async () => {
        const turn = turnOf(options)
        const history = historyText(options.history)
        const found =
            typeof options.questionId === 'string' && UUID.test(options.questionId)
                ? await GetApplicationQuestion(options.questionId)
                : null
        if (!found) throw new AppError('errors.ai.questionChat.questionDeleted')

        const task = await prepareAiTask('question-chat')
        const [opening, historyPrompt, journal, tracker] = await Promise.all([
            readPrompt(PROMPT_DIR, 'opening.md'),
            history ? readPrompt(PROMPT_DIR, 'history.md') : null,
            journalText(),
            GetApplicationTracker(found.trackerId),
        ])
        const [companyContext, listing] = await Promise.all([
            companyText(tracker),
            tracker ? listingText(tracker.jobListing) : 'None.',
        ])
        const context = fillPrompt(opening, {
            userName: task.user.firstName?.trim() || 'the user',
            today: nowIso().slice(0, 10),
            question: turn.question,
            limit: limitText(turn.characterLimit),
            answer: turn.text || 'Empty: nothing written yet.',
            listing,
            company: companyContext,
            journal,
        })
        const first = [
            context,
            historyPrompt && fillPrompt(historyPrompt, { transcript: history }),
            turn.undid && UNDID_NOTE,
            userTurn(turn.message),
        ]
        // A carried-on chat's history already holds its undo notes, so the first message adds none.
        const log = new ChatLog('question', found.question.id, options.history)
        const chat = new Chat(sessionId, emit, turn.text, turn.question, turn.characterLimit, log)
        return {
            conversation: chat,
            key: found.question.id,
            task,
            begin: () => chat.send(joinTurn(first), turn.message, turn.text),
        }
    })
    return { liveChats: liveUserChats() }
}

export function SendQuestionChatMessage(sessionId: string, turn: QuestionChatTurn): Promise<void> {
    chats.get(sessionId).turn(turnOf(turn))
    return Promise.resolve()
}

/** Stops the reply by ending the session; the renderer carries the chat on in a new one. */
export function StopQuestionChat(sessionId: string): Promise<void> {
    chats.stop(sessionId)
    return Promise.resolve()
}
