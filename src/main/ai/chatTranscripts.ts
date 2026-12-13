// The resume and question chats as the user saw them (sc-298), one file each in
// userData/chats, keyed by the document's front matter id or the question's id,
// so reopening either after a restart shows the conversation. Main writes them;
// the next message carries the chat on through the same history path as Stop.
// Edits a chat left waiting for review go in reviews/ beside them, written by the renderer.
import path from 'node:path'
import type {
    ChatTranscriptKind,
    ResumeChatMessage,
    SavedChatReview,
    SavedReviewFile,
} from '../../shared/resumeChat'
import { array, bool, nullable, num, object, optional, str } from '../ipc/check'
import { TranscriptFolder } from './transcriptFolder'

export type ChatTranscript = {
    version: 1
    messages: ResumeChatMessage[]
    updatedAt: string
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const FILE_ID = new RegExp(`^(resume|question)-${UUID}$`, 'i')
const KEY = new RegExp(`^${UUID}$`, 'i')

const ROLES = new Set<unknown>(['user', 'assistant', 'note'])

/** A chat's key if it can name a file, else null: a hand-written front matter id may not. */
export const chatKeyOf = (key: unknown) => (typeof key === 'string' && KEY.test(key) ? key : null)

/** The messages that can be shown, dropping any the renderer or an old file got wrong. */
export function chatMessagesOf(raw: unknown): ResumeChatMessage[] {
    if (!Array.isArray(raw)) return []
    return raw
        .filter(
            (m): m is ResumeChatMessage =>
                typeof m === 'object' &&
                m !== null &&
                ROLES.has((m as ResumeChatMessage).role) &&
                typeof (m as ResumeChatMessage).text === 'string' &&
                (m as ResumeChatMessage).text.trim() !== '',
        )
        .map(({ role, text }) => ({ role, text }))
}

function transcriptOf(raw: unknown): ChatTranscript | null {
    if (typeof raw !== 'object' || raw === null) return null
    const t = raw as Partial<ChatTranscript>
    if (t.version !== 1 || typeof t.updatedAt !== 'string') return null
    return { version: 1, messages: chatMessagesOf(t.messages), updatedAt: t.updatedAt }
}

const folder = new TranscriptFolder('chats', (id) => FILE_ID.test(id), transcriptOf)

const reviewFile = object<SavedReviewFile>({
    base: str,
    text: str,
    stale: array(object<SavedReviewFile['stale'][number]>({ start: num, end: num })),
})

/** A review as the renderer sends it, and as a file must read to be shown. */
export const chatReviewCheck = object<SavedChatReview>({
    files: object<SavedChatReview['files']>({
        document: optional(reviewFile),
        style: optional(reviewFile),
    }),
    accepted: bool,
    rejected: bool,
    untold: bool,
    pages: nullable(num),
})

type ChatReviewFile = { version: 1; review: SavedChatReview; updatedAt: string }

function reviewOf(raw: unknown): ChatReviewFile | null {
    if (typeof raw !== 'object' || raw === null) return null
    const r = raw as Partial<ChatReviewFile>
    if (r.version !== 1 || typeof r.updatedAt !== 'string') return null
    if (chatReviewCheck(r.review, 'review') !== null) return null
    return { version: 1, review: r.review!, updatedAt: r.updatedAt }
}

const reviews = new TranscriptFolder('chat reviews', (id) => FILE_ID.test(id), reviewOf)

const fileId = (kind: ChatTranscriptKind, key: string) => `${kind}-${key}`

/** Called once by main.ts with userData/chats. */
export function initChatTranscripts(dir: string) {
    folder.init(dir)
    reviews.init(path.join(dir, 'reviews'))
}

export async function chatTranscriptsSettled() {
    await Promise.all([folder.settled(), reviews.settled()])
}

/** Saves the chat, or deletes its file once nothing is left to show. */
export function writeChatTranscript(
    kind: ChatTranscriptKind,
    key: string,
    messages: ResumeChatMessage[],
) {
    const shown = chatMessagesOf(messages)
    if (!shown.length) return folder.delete(fileId(kind, key))
    return folder.write(fileId(kind, key), { version: 1, messages: shown, updatedAt: '' })
}

export async function readChatTranscript(kind: ChatTranscriptKind, key: unknown) {
    const valid = chatKeyOf(key)
    if (!valid) return []
    return (await folder.read(fileId(kind, valid)))?.messages ?? []
}

/** The edits a chat left waiting for review; null when none. */
export async function readChatReview(kind: ChatTranscriptKind, key: unknown) {
    const valid = chatKeyOf(key)
    if (!valid) return null
    return (await reviews.read(fileId(kind, valid)))?.review ?? null
}

/** Keeps the edits waiting for review, or deletes them once the review is over (null). */
export function writeChatReview(
    kind: ChatTranscriptKind,
    key: unknown,
    review: SavedChatReview | null,
) {
    const valid = chatKeyOf(key)
    if (!valid) return Promise.resolve()
    const id = fileId(kind, valid)
    return review ? reviews.write(id, { version: 1, review, updatedAt: '' }) : reviews.delete(id)
}

/** Logs that may still write, so a delete can stop them and a purge can keep them. */
const live = new Set<ChatLog>()

/** "New chat": the running session's log stops first, so its exit can't write the file back. */
export async function deleteChatTranscript(kind: ChatTranscriptKind, key: unknown) {
    const valid = chatKeyOf(key)
    if (!valid) return
    for (const log of live) if (log.file === fileId(kind, valid)) log.close()
    await Promise.all([folder.delete(fileId(kind, valid)), reviews.delete(fileId(kind, valid))])
}

/** Deletes chats, and reviews, not written to in `days` days, except running ones. Returns how many chats went. */
export async function purgeChatTranscripts(days: number, now?: number) {
    const keep = new Set([...live].map((log) => log.file).filter((f) => f !== null))
    const [chats] = await Promise.all([
        folder.purge(days, keep, now),
        reviews.purge(days, keep, now),
    ])
    return chats
}

/**
 * One session's record of its chat, seeded with the conversation it carries on.
 * Written at each message, reply end and exit, so a crash loses at most the reply in progress.
 */
export class ChatLog {
    readonly file: string | null
    private messages: ResumeChatMessage[]
    /** Where the reply in progress starts, so its text joins one message. */
    private replyFrom = 0
    private closed = false

    /** A null key (a document with no usable id) keeps nothing. */
    constructor(
        private kind: ChatTranscriptKind,
        private key: string | null,
        history: unknown,
    ) {
        this.file = key && fileId(kind, key)
        this.messages = chatMessagesOf(history)
    }

    /** The user's message, after the undo note when the model is told of one. */
    user(message: string, note?: string) {
        // Live from the first message, so a session that never opened isn't kept from the purge.
        if (this.file && !this.closed) live.add(this)
        if (note) this.messages.push({ role: 'note', text: note })
        this.messages.push({ role: 'user', text: message })
        this.replyFrom = this.messages.length
        this.save()
    }

    /** Text the user was shown, held until the reply ends or the session exits. */
    text(text: string) {
        const last = this.messages.at(-1)
        if (last?.role === 'assistant' && this.messages.length > this.replyFrom) last.text += text
        else this.messages.push({ role: 'assistant', text })
    }

    save() {
        if (!this.key || this.closed) return
        writeChatTranscript(this.kind, this.key, this.messages).catch((err: unknown) =>
            console.warn('[chat] could not save the conversation', err),
        )
    }

    /** No more writes: the session ended, or the user cleared the chat. */
    close() {
        this.closed = true
        live.delete(this)
    }
}
