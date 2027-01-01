// One application question being edited (sc-429): edits save on a pause, an
// outside change shows only when nothing of ours is waiting, and a question that
// goes and comes back (delete, then undo) reappears.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import {
    QUESTION_SAVE_DELAY_MS,
    createQuestionDraft,
    type QuestionDraft,
} from '../../../src/composables/questionDraft'
import { failureNotice } from '../../../src/composables/failureNotice'
import type { ApplicationQuestion } from '../../../src/models'
import { useApplicationStore } from '../../../src/store/applications'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildApplicationQuestion, buildApplicationTracker } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { seedApplicationTrackers } from '../helpers/applications'

usePiniaPerTest()

let api: FakeApi
let draft: QuestionDraft

const TRACKER = 'tracker'
const QUESTION = 'question'

/** The question as the store holds it. */
const stored = () =>
    useApplicationStore()
        .applicationTrackers.find((t) => t.id === TRACKER)!
        .questions.find((q) => q.id === QUESTION)

/** Replaces the stored question, as a re-read after another view's write would. */
function changeOutside(fields: Partial<ApplicationQuestion>) {
    const store = useApplicationStore()
    const tracker = store.trackerById.get(TRACKER)!
    store.placeApplicationTracker(TRACKER, {
        ...tracker,
        questions: tracker.questions.map((q) => (q.id === QUESTION ? { ...q, ...fields } : q)),
    })
}

beforeEach(() => {
    vi.useFakeTimers()
    api = fakeApi()
    api.updateApplicationQuestion.mockImplementation((q) => Promise.resolve({ ...q }))
    seedApplicationTrackers([
        buildApplicationTracker({
            id: TRACKER,
            questions: [buildApplicationQuestion({ id: QUESTION, question: 'Why us?' })],
        }),
    ])
    draft = createQuestionDraft(TRACKER, QUESTION)
})

afterEach(() => {
    draft.dispose()
    vi.useRealTimers()
})

async function type(fields: Partial<ApplicationQuestion>) {
    Object.assign(draft.fields.value!, fields)
    await nextTick()
}

describe('saving', () => {
    it('saves after the pause, not before, with every field', async () => {
        await type({ answer: 'Because.' })
        await vi.advanceTimersByTimeAsync(QUESTION_SAVE_DELAY_MS - 1)
        expect(api.updateApplicationQuestion).not.toHaveBeenCalled()

        await vi.advanceTimersByTimeAsync(1)
        expect(api.updateApplicationQuestion).toHaveBeenCalledWith(
            expect.objectContaining({ id: QUESTION, question: 'Why us?', answer: 'Because.' }),
        )
        expect(stored()?.answer).toBe('Because.')
    })

    it('saves once for edits inside one pause, with the last of them', async () => {
        await type({ answer: 'B' })
        await vi.advanceTimersByTimeAsync(QUESTION_SAVE_DELAY_MS / 2)
        await type({ answer: 'Be', characterLimit: 300 })
        await vi.advanceTimersByTimeAsync(QUESTION_SAVE_DELAY_MS)

        expect(api.updateApplicationQuestion).toHaveBeenCalledOnce()
        expect(api.updateApplicationQuestion).toHaveBeenCalledWith(
            expect.objectContaining({ answer: 'Be', characterLimit: 300 }),
        )
    })

    it('saves at once on flush, and on dispose', async () => {
        await type({ answer: 'Now.' })
        await draft.flush()
        expect(api.updateApplicationQuestion).toHaveBeenCalledOnce()

        await type({ answer: 'On close.' })
        draft.dispose()
        await vi.runAllTimersAsync()
        expect(api.updateApplicationQuestion).toHaveBeenLastCalledWith(
            expect.objectContaining({ answer: 'On close.' }),
        )
    })

    it("doesn't save a blank question, and says so until there is text", async () => {
        await type({ question: '  ' })
        await vi.advanceTimersByTimeAsync(QUESTION_SAVE_DELAY_MS)
        expect(api.updateApplicationQuestion).not.toHaveBeenCalled()
        expect(draft.error.value).toBe('Add the question before it can be saved.')

        await type({ question: 'Why this team?' })
        await vi.advanceTimersByTimeAsync(QUESTION_SAVE_DELAY_MS)
        expect(api.updateApplicationQuestion).toHaveBeenCalledOnce()
        expect(draft.error.value).toBeNull()
    })

    it('shows a failed save', async () => {
        api.updateApplicationQuestion.mockRejectedValue(new Error('disk full'))
        await type({ answer: 'x' })
        await vi.advanceTimersByTimeAsync(QUESTION_SAVE_DELAY_MS)
        expect(draft.error.value).toContain('disk full')
    })
})

describe('changes from elsewhere', () => {
    it('shows an outside change when nothing is waiting', async () => {
        changeOutside({ answer: 'From the other page.' })
        await nextTick()
        expect(draft.fields.value?.answer).toBe('From the other page.')
    })

    it('keeps our edit over an outside change while it waits to save', async () => {
        await type({ answer: 'Mine.' })
        changeOutside({ answer: 'Theirs.' })
        await nextTick()
        expect(draft.fields.value?.answer).toBe('Mine.')
    })

    it('keeps an outside change to a field we left alone when our edit saves', async () => {
        await type({ answer: 'Mine.' })
        changeOutside({ characterLimit: 500 })
        await vi.advanceTimersByTimeAsync(QUESTION_SAVE_DELAY_MS)
        expect(api.updateApplicationQuestion).toHaveBeenCalledWith(
            expect.objectContaining({ answer: 'Mine.', characterLimit: 500 }),
        )
        expect(draft.fields.value?.characterLimit).toBe(500)
    })

    it('raises changedOutside over edits that can wait no longer to save, and Reload drops them', async () => {
        await type({ question: '' })
        await vi.advanceTimersByTimeAsync(QUESTION_SAVE_DELAY_MS)
        changeOutside({ answer: 'Theirs.' })
        await nextTick()
        expect(draft.changedOutside.value).toBe(true)
        expect(draft.fields.value?.question).toBe('')

        draft.reload()
        expect(draft.changedOutside.value).toBe(false)
        expect(draft.fields.value).toMatchObject({ question: 'Why us?', answer: 'Theirs.' })
        await vi.advanceTimersByTimeAsync(QUESTION_SAVE_DELAY_MS)
        expect(api.updateApplicationQuestion).not.toHaveBeenCalled()
    })

    it('empties when the question is deleted and comes back when it is restored', async () => {
        const question = stored()!
        const store = useApplicationStore()
        const tracker = store.trackerById.get(TRACKER)!
        store.placeApplicationTracker(TRACKER, { ...tracker, questions: [] })
        await nextTick()
        expect(draft.fields.value).toBeNull()

        store.placeApplicationTracker(TRACKER, { ...tracker, questions: [question] })
        await nextTick()
        expect(draft.fields.value?.question).toBe('Why us?')
    })
})

// covers APP-29
it('says so when the last typing fails to save as the editor closes', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    failureNotice.value = null
    api.updateApplicationQuestion.mockRejectedValue(new Error('The disk is full.'))
    await type({ answer: 'Because.' })
    draft.dispose()
    await vi.advanceTimersByTimeAsync(0)
    expect(failureNotice.value).toEqual({ text: "Your change wasn't saved: The disk is full." })
})

describe('closing the editor after its save failed', () => {
    beforeEach(async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        failureNotice.value = null
        api.updateApplicationQuestion.mockRejectedValueOnce(new Error('The disk is full.'))
        await type({ answer: 'Because.' })
        await vi.advanceTimersByTimeAsync(QUESTION_SAVE_DELAY_MS)
        expect(draft.error.value).toBe('The disk is full.')
        expect(failureNotice.value).toBeNull()
    })

    // covers APP-29
    it('tries again', async () => {
        draft.dispose()
        await vi.advanceTimersByTimeAsync(0)
        expect(stored()?.answer).toBe('Because.')
        expect(failureNotice.value).toBeNull()
    })

    // covers APP-29
    it('leaves a change made elsewhere since alone, and says so', async () => {
        changeOutside({ answer: 'Theirs.' })
        await nextTick()
        draft.dispose()
        await vi.advanceTimersByTimeAsync(0)
        expect(stored()?.answer).toBe('Theirs.')
        expect(failureNotice.value).toEqual({
            text: "Your change wasn't saved: The disk is full.",
        })
    })

    // covers APP-29
    it('says nothing when the same text has been stored since', async () => {
        changeOutside({ answer: 'Because.' })
        await nextTick()
        draft.dispose()
        await vi.advanceTimersByTimeAsync(0)
        expect(failureNotice.value).toBeNull()
    })

    // covers APP-29
    it('says so when that fails too', async () => {
        api.updateApplicationQuestion.mockRejectedValueOnce(new Error('Still full.'))
        draft.dispose()
        await vi.advanceTimersByTimeAsync(0)
        expect(failureNotice.value).toEqual({ text: "Your change wasn't saved: Still full." })
    })
})

// covers APP-29
it('says an answer is lost when the editor closes with no question to keep it under', async () => {
    failureNotice.value = null
    await type({ question: '', answer: 'Because.' })
    draft.dispose()
    await vi.advanceTimersByTimeAsync(0)
    expect(api.updateApplicationQuestion).not.toHaveBeenCalled()
    expect(failureNotice.value).toEqual({
        text: expect.stringContaining("Your change wasn't saved") as unknown,
    })
})

describe('closing an emptied question that changed elsewhere', () => {
    beforeEach(async () => {
        failureNotice.value = null
        await type({ question: '' })
        await vi.advanceTimersByTimeAsync(QUESTION_SAVE_DELAY_MS)
        changeOutside({ answer: 'Theirs.' })
        await nextTick()
        expect(draft.changedOutside.value).toBe(true)
    })

    // covers APP-29
    it('saves a question typed since, on top of that change', async () => {
        await type({ question: 'Why now?' })
        draft.dispose()
        await vi.advanceTimersByTimeAsync(0)
        expect(stored()).toMatchObject({ question: 'Why now?', answer: 'Theirs.' })
        expect(failureNotice.value).toBeNull()
    })

    // covers APP-29
    it('says nothing once its text is back', async () => {
        await type({ question: 'Why us?' })
        draft.dispose()
        await vi.advanceTimersByTimeAsync(0)
        expect(failureNotice.value).toBeNull()
    })

    // covers APP-29
    it('says nothing when the question is gone', async () => {
        const store = useApplicationStore()
        const tracker = store.trackerById.get(TRACKER)!
        store.placeApplicationTracker(TRACKER, { ...tracker, questions: [] })
        await nextTick()
        draft.dispose()
        await vi.advanceTimersByTimeAsync(0)
        expect(failureNotice.value).toBeNull()
    })
})

// covers APP-29
it('saves text put back while its save was on its way, after a change made elsewhere', async () => {
    let land!: () => void
    api.updateApplicationQuestion.mockImplementationOnce(
        (q) => new Promise((resolve) => (land = () => resolve({ ...q }))),
    )
    await type({ answer: 'Because.' })
    await vi.advanceTimersByTimeAsync(QUESTION_SAVE_DELAY_MS)
    await type({ answer: '' })
    land()
    await vi.advanceTimersByTimeAsync(0)
    changeOutside({ question: 'Why them?' })
    await nextTick()
    draft.dispose()
    await vi.advanceTimersByTimeAsync(0)
    expect(stored()).toMatchObject({ question: 'Why them?', answer: '' })
})
