// What the renderer and main agree on for the AI chat under an application
// question (sc-429). Same import rules as ipcContract.ts: no electron, no node, no drizzle.
import type { ResumeChatEventBody, ResumeChatMessage } from './resumeChat'

/** One message from the user, with the question as it stands when they send it. */
export type QuestionChatTurn = {
    message: string
    /** The answer field's text, unsaved edits included. */
    text: string
    /** The user undid the answer the last reply wrote. */
    undid?: boolean
    /** The question and limit can change between messages, so each one brings them. */
    question: string
    characterLimit: number | null
}

export type QuestionChatStartOptions = QuestionChatTurn & {
    questionId: string
    /** The conversation so far, when a stopped chat carries on in a new session. */
    history: ResumeChatMessage[]
}

/**
 * The resume chat's events, so the renderer runs both chats the same way.
 * `document` carries the answer; there is no style.
 */
export type QuestionChatEventBody = Exclude<ResumeChatEventBody, { type: 'style' }>

export type QuestionChatEvent = QuestionChatEventBody & { sessionId: string }
