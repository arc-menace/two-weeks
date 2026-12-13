// The AI chats of a page that is gone (sc-427): the Resumes page drops every buffer when the
// user leaves, but a chat's conversation and a reply in progress shouldn't go with them.
// The page parks each chat here by what it is about and takes it back when that is open again.
import type { QuestionDraft } from './questionDraft'
import type { QuestionChat } from './questionChat'
import type { ResumeChat } from './resumeChat'

/** A question's chat keeps its draft: the answer saves through the store, so edits land while away. */
export type KeptQuestionChat = { chat: QuestionChat; draft: QuestionDraft }

type Kept = { kind: 'resume'; chat: ResumeChat } | ({ kind: 'question' } & KeptQuestionChat)

const kept = new Map<string, Kept>()

/**
 * A document's key: its front matter id, else its path. Not the Monaco model, which goes
 * with the page; an id survives a rename while the page is away, a path doesn't.
 */
export const resumeChatKey = (id: string | null, path: string) =>
    id ? `resume:${id}` : `resume-path:${path}`

const questionKey = (questionId: string) => `question:${questionId}`

function forget(key: string) {
    const old = kept.get(key)
    if (!old) return
    kept.delete(key)
    old.chat.dispose()
    if (old.kind === 'question') old.draft.dispose()
}

/** Parks a detached chat; one already parked under the key (a copied document's id) is disposed. */
export function keepResumeChat(key: string, chat: ResumeChat) {
    forget(key)
    kept.set(key, { kind: 'resume', chat })
}

export function keepQuestionChat(questionId: string, entry: KeptQuestionChat) {
    forget(questionKey(questionId))
    kept.set(questionKey(questionId), { kind: 'question', ...entry })
}

/** The parked chat for `key`, no longer parked; the caller attaches it. */
export function takeResumeChat(key: string): ResumeChat | undefined {
    const found = kept.get(key)
    if (found?.kind !== 'resume') return undefined
    kept.delete(key)
    return found.chat
}

export function takeQuestionChat(questionId: string): KeptQuestionChat | undefined {
    const found = kept.get(questionKey(questionId))
    if (found?.kind !== 'question') return undefined
    kept.delete(questionKey(questionId))
    return { chat: found.chat, draft: found.draft }
}

/** With AI turned off, nothing parked should run or come back. */
export function disposeKeptChats() {
    for (const key of [...kept.keys()]) forget(key)
}

export const keptChatCount = () => kept.size
