// Not tied to a component so the editor and AI chat share one draft; dispose() flushes pending saves.
import { computed, effectScope, ref, watch } from 'vue'
import type { ApplicationQuestion } from '../models'
import { useApplicationStore } from '../store/applications'
import { showFailure } from './failureNotice'
import { ipcErrorMessage } from './ipcError'
import { rebaseDraft } from './outsideChange'
import { t } from '../i18n'

export type QuestionFields = Pick<
    ApplicationQuestion,
    'question' | 'answer' | 'characterLimit' | 'blockOverLimit'
>

/** How long typing pauses before it saves. */
export const QUESTION_SAVE_DELAY_MS = 500

const fieldsOf = (q: ApplicationQuestion): QuestionFields => ({
    question: q.question,
    answer: q.answer,
    characterLimit: q.characterLimit,
    blockOverLimit: q.blockOverLimit,
})

const same = (a: QuestionFields, b: QuestionFields) =>
    a.question === b.question &&
    a.answer === b.answer &&
    a.characterLimit === b.characterLimit &&
    a.blockOverLimit === b.blockOverLimit

export function createQuestionDraft(trackerId: string, questionId: string) {
    const store = useApplicationStore()
    const scope = effectScope(true)

    const stored = computed(() =>
        store.applicationTrackers
            .find((t) => t.id === trackerId)
            ?.questions.find((q) => q.id === questionId),
    )

    const start = stored.value ? fieldsOf(stored.value) : null
    /** Null once the question is gone (deleted here or elsewhere). */
    const fields = ref<QuestionFields | null>(start && { ...start })
    /** What was last saved or read, so an outside change can be told from our own. */
    let saved: QuestionFields | null = start
    const error = ref<string | null>(null)
    const saving = ref(false)
    /** Changed elsewhere while edits wait that can't save yet (an empty question). */
    const changedOutside = ref(false)
    let timer: ReturnType<typeof setTimeout> | undefined
    let queued = false
    let disposed = false

    const pending = () => timer !== undefined || saving.value || queued

    async function save() {
        clearTimeout(timer)
        timer = undefined
        const next = fields.value
        const question = stored.value
        if (!next || !question || (saved && same(next, saved))) return
        // An empty question can't be stored; it waits until there is text.
        if (!next.question.trim()) {
            error.value = t('composables.questionDraft.questionRequired')
            if (disposed) showFailure(error.value)
            return
        }
        if (saving.value) {
            queued = true
            return
        }
        saving.value = true
        error.value = null
        const typed = { ...next }
        // Only what was typed since the last save or read, so a change made elsewhere to the rest survives.
        const sent = saved ? rebaseDraft(typed, saved, fieldsOf(question)) : typed
        try {
            await store.updateApplicationQuestion(trackerId, { ...question, ...sent })
            saved = sent
            changedOutside.value = false
            if (fields.value && same(fields.value, typed)) fields.value = { ...sent }
        } catch (err) {
            error.value = ipcErrorMessage(err)
            // The editor and its error line are gone. One queued behind it tries again first.
            if (disposed && !queued) showFailure(error.value)
        } finally {
            saving.value = false
        }
        if (queued) {
            queued = false
            await save()
        }
    }

    scope.run(() => {
        watch(
            fields,
            (next) => {
                if (!next || (saved && same(next, saved))) return
                clearTimeout(timer)
                timer = setTimeout(() => void save(), QUESTION_SAVE_DELAY_MS)
            },
            { deep: true },
        )
        // A change from elsewhere (the other page, undo of a delete) shows unless we have edits waiting.
        watch(stored, (question) => {
            if (!question) {
                fields.value = null
                return
            }
            const incoming = fieldsOf(question)
            // Back from a delete's undo: show it again even though nothing in it changed.
            if (!fields.value) {
                saved = incoming
                fields.value = { ...incoming }
                return
            }
            if (saved && same(incoming, saved)) return
            // A save on its way rebases onto it; edits that can't save yet keep it until Reload.
            if (pending()) return
            if (fields.value && saved && !same(fields.value, saved)) {
                changedOutside.value = true
                return
            }
            saved = incoming
            fields.value = { ...incoming }
        })
    })

    /** Drops the waiting edits for the question as stored. */
    function reload() {
        clearTimeout(timer)
        timer = undefined
        const question = stored.value
        if (!question) return
        saved = fieldsOf(question)
        fields.value = { ...saved }
        changedOutside.value = false
        error.value = null
    }

    /** Typing whose save failed, over a question changed elsewhere since: saving would write over that. */
    const stuck = () => changedOutside.value && timer === undefined && error.value !== null

    /** Saves now rather than after the pause, and again what failed to save. */
    function flush() {
        return stuck() ? Promise.resolve() : save()
    }

    function dispose() {
        disposed = true
        const question = stored.value
        const unsaved =
            question &&
            fields.value &&
            ![saved, fieldsOf(question)].some((kept) => kept && same(fields.value!, kept))
        if (stuck()) {
            if (unsaved && error.value !== null) showFailure(error.value)
        } else void save()
        scope.stop()
    }

    return { fields, error, saving, changedOutside, reload, flush, dispose }
}

export type QuestionDraft = ReturnType<typeof createQuestionDraft>
