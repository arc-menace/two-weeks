// The question chat's renderer side (sc-429): the resume chat's conversation run
// over the question chat's channels. Guards the adapter: each message carries the
// question and limit as they are then, and the model's answer lands in the draft
// only when the answer still reads as main was sent it.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import {
    ANSWER_SKIPPED,
    createQuestionChat,
    type QuestionChat,
} from '../../../src/composables/questionChat'
import { createQuestionDraft, type QuestionDraft } from '../../../src/composables/questionDraft'
import type { QuestionChatEventBody } from '../../../src/shared/questionChat'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildApplicationQuestion, buildApplicationTracker } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { seedApplicationTrackers } from '../helpers/applications'
import { t } from '../../../src/i18n'

usePiniaPerTest()

let api: FakeApi
let draft: QuestionDraft
let chat: QuestionChat

beforeEach(() => {
    api = fakeApi()
    api.startQuestionChat.mockResolvedValue({ liveChats: 1 })
    api.sendQuestionChatMessage.mockResolvedValue(undefined)
    api.stopQuestionChat.mockResolvedValue(undefined)
    api.updateApplicationQuestion.mockImplementation((q) => Promise.resolve({ ...q }))
    seedApplicationTrackers([
        buildApplicationTracker({
            id: 'tracker',
            questions: [
                buildApplicationQuestion({
                    id: 'q-1',
                    question: 'Why us?',
                    answer: 'Draft.',
                    characterLimit: 300,
                }),
            ],
        }),
    ])
    draft = createQuestionDraft('tracker', 'q-1')
    chat = createQuestionChat('q-1', draft, { api })
})

afterEach(() => {
    chat.dispose()
    draft.dispose()
})

const sessionId = () => api.startQuestionChat.mock.calls.at(-1)![0]
const emit = (body: QuestionChatEventBody) =>
    api.emit('onQuestionChatEvent', { ...body, sessionId: sessionId() })

describe('messages', () => {
    it('start the session with the question, its limit and the answer as typed', async () => {
        await chat.send('Draft an answer.')
        expect(api.startQuestionChat).toHaveBeenCalledWith(expect.any(String), {
            message: 'Draft an answer.',
            text: 'Draft.',
            undid: undefined,
            history: [],
            questionId: 'q-1',
            question: 'Why us?',
            characterLimit: 300,
        })
    })

    it('carry the question and limit as they are when each one is sent', async () => {
        await chat.send('Draft it.')
        emit({ type: 'turnEnd' })
        draft.fields.value!.question = 'Why this team?'
        draft.fields.value!.characterLimit = null
        await chat.send('Again.')
        expect(api.sendQuestionChatMessage).toHaveBeenCalledWith(
            sessionId(),
            expect.objectContaining({
                message: 'Again.',
                question: 'Why this team?',
                characterLimit: null,
            }),
        )
    })
})

describe('the answer', () => {
    it('lands in the draft, and Undo changes puts the old one back', async () => {
        await chat.send('Shorter.')
        emit({ type: 'document', text: 'Short.' })
        emit({ type: 'turnEnd' })
        await nextTick()
        expect(draft.fields.value?.answer).toBe('Short.')

        const reply = chat.messages.value.findLast((m) => m.role === 'assistant')!
        expect(chat.undo(reply.id)).toBe(true)
        expect(draft.fields.value?.answer).toBe('Draft.')
    })

    it('is skipped when the answer changed while the AI replied', async () => {
        await chat.send('Shorter.')
        draft.fields.value!.answer = 'Typed meanwhile.'
        emit({ type: 'document', text: 'Short.' })
        expect(draft.fields.value?.answer).toBe('Typed meanwhile.')
        expect(chat.error.value).toBe(t(ANSWER_SKIPPED))
    })

    it('counts an undo by hand as undoing the reply', async () => {
        await chat.send('Shorter.')
        emit({ type: 'document', text: 'Short.' })
        emit({ type: 'turnEnd' })
        await nextTick()
        draft.fields.value!.answer = 'Draft.'
        await nextTick()
        expect(chat.messages.value.at(-1)).toMatchObject({
            role: 'note',
            text: "You undid the AI's edits",
        })
    })
})

it('stops its session on dispose', async () => {
    await chat.send('Draft it.')
    chat.dispose()
    expect(api.stopQuestionChat).toHaveBeenCalledWith(sessionId())
})

// The draft outlives the Resumes page with the chat, so an answer written while away lands (sc-427).
describe('while no page shows the chat', () => {
    it('lets a reply finish into the draft, then stops the session', async () => {
        await chat.send('Shorter.')
        chat.detach()
        emit({ type: 'document', text: 'Short.' })
        emit({ type: 'turnEnd' })
        await flushPromises()
        expect(draft.fields.value!.answer).toBe('Short.')
        expect(api.stopQuestionChat).toHaveBeenCalledOnce()
        expect(chat.unseen.value).toBe(true)
        await chat.attach()
        expect(chat.undoableId.value).not.toBeNull()
    })
})
