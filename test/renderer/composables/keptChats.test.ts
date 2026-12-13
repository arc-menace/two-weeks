// Where the Resumes page parks its AI chats while the user is elsewhere (sc-427): taken back
// by what each is about, never two under one key, and all gone when AI is turned off.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
    disposeKeptChats,
    keepQuestionChat,
    keepResumeChat,
    keptChatCount,
    resumeChatKey,
    takeQuestionChat,
    takeResumeChat,
} from '../../../src/composables/keptChats'
import type { QuestionChat } from '../../../src/composables/questionChat'
import type { QuestionDraft } from '../../../src/composables/questionDraft'
import type { ResumeChat } from '../../../src/composables/resumeChat'

const fakeChat = () => ({ dispose: vi.fn() }) as unknown as ResumeChat & { dispose: () => void }
const fakeQuestion = () => ({
    chat: { dispose: vi.fn() } as unknown as QuestionChat,
    draft: { dispose: vi.fn() } as unknown as QuestionDraft,
})

afterEach(() => disposeKeptChats())

describe('resumeChatKey', () => {
    it('keys by the front matter id, so a rename while away keeps the chat', () => {
        expect(resumeChatKey('id-1', 'a/Resume')).toBe(resumeChatKey('id-1', 'b/Renamed'))
    })

    it('falls back to the path for a document with no id', () => {
        expect(resumeChatKey(null, 'a/Resume')).not.toBe(resumeChatKey(null, 'b/Resume'))
        expect(resumeChatKey(null, 'a/Resume')).not.toBe(resumeChatKey('a/Resume', 'x'))
    })
})

describe('parking', () => {
    it('gives a parked chat back once, by its key', () => {
        const chat = fakeChat()
        keepResumeChat('resume:1', chat)
        expect(takeResumeChat('resume:1')).toBe(chat)
        expect(takeResumeChat('resume:1')).toBeUndefined()
        expect(chat.dispose).not.toHaveBeenCalled()
    })

    it("disposes the chat already parked under a key, as for a copied document's id", () => {
        const first = fakeChat()
        keepResumeChat('resume:1', first)
        keepResumeChat('resume:1', fakeChat())
        expect(first.dispose).toHaveBeenCalledOnce()
        expect(keptChatCount()).toBe(1)
    })

    it('keeps a question chat with its draft, apart from documents', () => {
        const kept = fakeQuestion()
        keepQuestionChat('q-1', kept)
        expect(takeResumeChat('question:q-1')).toBeUndefined()
        expect(takeQuestionChat('q-1')).toEqual(kept)
    })

    it('disposes every parked chat and draft when AI goes off', () => {
        const chat = fakeChat()
        const question = fakeQuestion()
        keepResumeChat('resume:1', chat)
        keepQuestionChat('q-1', question)
        disposeKeptChats()
        expect(chat.dispose).toHaveBeenCalledOnce()
        expect(question.chat.dispose).toHaveBeenCalledOnce()
        expect(question.draft.dispose).toHaveBeenCalledOnce()
        expect(keptChatCount()).toBe(0)
    })
})
