// What the renderer and main agree on for the AI chat under a resume or cover
// letter (sc-292). Same import rules as ipcContract.ts: no electron, no node, no drizzle.
import { t, type Message } from '../i18n'
import type { AiUsage } from './ai'
import type { STYLE_FILE, TEMPLATE_FILE } from './documents'

/** Longest message the user can send in one turn. */
export const MAX_RESUME_CHAT_MESSAGE_LENGTH = 20_000

/**
 * Live resume and question chat sessions past which the app warns, never refuses (sc-290):
 * each holds a CLI process and spends the user's plan limits.
 */
export const RECOMMENDED_LIVE_CHATS = 3

/** What a chat's start answers once its session is up. */
export type ChatStarted = {
    /** The user's live resume and question chat sessions, this one included. */
    liveChats: number
}

/** The chat as the user saw it; `note` is the app's own line ("You undid the AI's edits"). */
export type ResumeChatMessage = { role: 'user' | 'assistant' | 'note'; text: string }

/** The note an undo leaves; main writes the same line into the saved chat (sc-298). */
export const undoNote = () => t('shared.resumeChat.undoNote')

/** Which of a reply's proposed edits the user rejected in review (sc-291). */
export const REJECTED_EDITS = ['all', 'some'] as const
export type RejectedEdits = (typeof REJECTED_EDITS)[number]

/** The note a review that rejected edits leaves, written into the saved chat like the undo's. */
export const rejectNote = (rejected: RejectedEdits) =>
    t(rejected === 'all' ? 'shared.resumeChat.rejectNote' : 'shared.resumeChat.rejectSomeNote')

/** Which chat a saved conversation belongs to: keyed by document id or question id. */
export const CHAT_TRANSCRIPT_KINDS = ['resume', 'question'] as const
export type ChatTranscriptKind = (typeof CHAT_TRANSCRIPT_KINDS)[number]

/** One file's edits waiting for review, as saved: see ProposedFile in resumeChatReview.ts. */
export type SavedReviewFile = {
    base: string
    text: string
    stale: { start: number; end: number }[]
}

/**
 * A chat's edits waiting for review, kept beside its conversation so they outlive a restart.
 * The replies that made them aren't kept: the restored chat gives them to its last reply.
 */
export type SavedChatReview = {
    files: { document?: SavedReviewFile; style?: SavedReviewFile }
    accepted: boolean
    rejected: boolean
    untold: boolean
    pages: number | null
}

/** The document's look file: its open Style tab's buffer, else the file, `\n` line ends. */
export type ResumeChatStyle = { name: typeof STYLE_FILE | typeof TEMPLATE_FILE; text: string }

/** One message from the user, with the document as it stands when they send it. */
export type ResumeChatTurn = {
    message: string
    /** The editor's buffer, not the file, with `\n` line ends. */
    text: string
    /** The user undid the edits of the last reply that made any. */
    undid?: boolean
    /** The user rejected these of the edits proposed since the model last heard (sc-291). */
    rejected?: RejectedEdits
    /** Null when it couldn't be read; the model is then told it can't edit the style. */
    style?: ResumeChatStyle | null
    /** A request to shorten the document to its page limit (sc-294), which the check then holds it to. */
    shorten?: boolean
}

export type ResumeChatStartOptions = ResumeChatTurn & {
    /** The document's path in the resume folder, for its name. */
    path: string
    /** The application the document is linked to, whose listing the model is given. */
    trackerId: string | null
    /** The conversation so far, when a stopped chat carries on in a new session. */
    history: ResumeChatMessage[]
}

/**
 * Everything main tells the renderer about a chat. The provider's own stream and
 * the edit blocks never cross; only these.
 */
export type ResumeChatEventBody =
    | { type: 'text'; text: string }
    /** A hidden edit block has started, or edits are being corrected. */
    | { type: 'editing' }
    /** The document after an edit, `\n` line ends. */
    | { type: 'document'; text: string }
    /** The look file after an edit, `\n` line ends. */
    | { type: 'style'; text: string }
    /** The app is rendering the reply's result to check it. */
    | { type: 'checking' }
    /** The check rendered the reply's result to a PDF of this many pages (sc-291). */
    | { type: 'checked'; pages: number }
    /** `usage` is the reply's tokens, when the provider reported any. */
    | { type: 'turnEnd'; usage?: AiUsage }
    /** The session's tokens so far, as they come in. */
    | { type: 'usage'; usage: AiUsage }
    /** `signIn`: signing the provider in again would fix it, so the chat offers to (sc-391). */
    | { type: 'error'; message: Message; signIn?: true }
    | { type: 'ended' }

export type ResumeChatEvent = ResumeChatEventBody & { sessionId: string }
