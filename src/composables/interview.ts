// Renderer-side state for one "interview me" session: the conversation as the
// user sees it, whose turn it is, and the working copy of the job. The CLI
// itself runs in main, which also keeps the transcript and working copy on disk;
// this only sends messages and edits. Every change to state is an action folded
// by interviewReducer (interviewState.ts); the async calls here only dispatch.
import { computed, onScopeDispose, ref, shallowRef } from 'vue'
import type {
    InterviewForm,
    InterviewEdit,
    InterviewResume,
    InterviewStartOptions,
    SavedInterview,
} from '../shared/ai'
import { ipcErrorMessage } from './ipcError'
import {
    blankInterview,
    interviewReducer,
    replyOf,
    sessionOf,
    statusOf,
    type InterviewAction,
} from './interviewState'

export type { InterviewMessage, InterviewStatus } from './interviewState'

/** Start options without the ids, which this picks. Omitted per member, so the union stays. */
export type InterviewOptions = InterviewStartOptions extends infer T
    ? T extends unknown
        ? Omit<T, 'transcriptId' | 'resume'>
        : never
    : never

export function useInterview() {
    const state = shallowRef(blankInterview())
    let unsubscribe: (() => void) | null = null
    /** Every session this interview has run in, for the dev trace. Not the reducer's: nothing turns on it. */
    const sessionIds = ref<string[]>([])

    /** False when the action did not apply, so the caller skips its call to main. */
    function dispatch(action: InterviewAction) {
        const next = interviewReducer(state.value, action)
        if (next === state.value) return false
        state.value = next
        // With no session left, nothing more should arrive from main.
        if (!sessionOf(next.turn)) {
            unsubscribe?.()
            unsubscribe = null
        }
        return true
    }

    /** Opens the session a start or resume dispatched; false if main refused it. */
    async function open(id: string, options: InterviewStartOptions) {
        sessionIds.value.push(id)
        unsubscribe = window.api.onInterviewEvent((event) => dispatch({ type: 'event', event }))
        try {
            await window.api.startInterview(id, options)
            dispatch({ type: 'started', sessionId: id })
            return true
        } catch (err) {
            dispatch({ type: 'startFailed', sessionId: id, error: ipcErrorMessage(err) })
            return false
        }
    }

    /** A fresh interview. Main retires any open transcript for the same job or form. */
    async function start(options: InterviewOptions) {
        await stop()
        const sessionId = crypto.randomUUID()
        const transcriptId = crypto.randomUUID()
        if (!dispatch({ type: 'start', sessionId, transcriptId })) return
        sessionIds.value = []
        await open(sessionId, { ...options, transcriptId })
    }

    /** Shows a transcript kept from an earlier session, paused until resumed. */
    async function restore(saved: SavedInterview) {
        await stop()
        if (dispatch({ type: 'restore', saved })) sessionIds.value = []
    }

    /** Carries a paused interview on in a new session. False if it could not. */
    async function resume(options: InterviewOptions, how: InterviewResume) {
        const sessionId = crypto.randomUUID()
        const transcriptId = state.value.transcriptId
        if (!transcriptId || !dispatch({ type: 'resume', sessionId, how })) return false
        return open(sessionId, { ...options, transcriptId, resume: how })
    }

    /**
     * False if main rejected it; the bubble is removed so the caller can restore
     * the text. `draft` is the new item's form, kept with the transcript.
     */
    async function send(text: string, draft?: InterviewForm): Promise<boolean> {
        const id = sessionOf(state.value.turn)
        if (!id || !dispatch({ type: 'send', text })) return false
        try {
            await window.api.sendInterviewMessage(id, text.trim(), draft)
            return true
        } catch (err) {
            dispatch({ type: 'replyFailed', sessionId: id, error: ipcErrorMessage(err) })
            return false
        }
    }

    /**
     * The user's edit to the working copy, between turns, running or paused.
     * False if main refused it; `error` then says why.
     */
    async function edit(change: InterviewEdit): Promise<boolean> {
        const id = state.value.transcriptId
        if (!id || !dispatch({ type: 'edit' })) return false
        try {
            const after = await window.api.editInterview(id, change)
            return dispatch({ type: 'edited', transcriptId: id, ...after })
        } catch (err) {
            dispatch({ type: 'editFailed', transcriptId: id, error: ipcErrorMessage(err) })
            return false
        }
    }

    /** A company changed on the new-experience form becomes the user's edit, so a fill keeps it. */
    async function syncForm(draft: InterviewForm) {
        const id = state.value.transcriptId
        if (!id || !dispatch({ type: 'edit' })) return
        try {
            const after = await window.api.syncInterviewForm(id, draft)
            if (after) dispatch({ type: 'edited', transcriptId: id, ...after })
        } catch (err) {
            dispatch({ type: 'editFailed', transcriptId: id, error: ipcErrorMessage(err) })
        }
    }

    /** Ends the process. The conversation stays, paused, and its transcript stays open. */
    async function stop() {
        const id = sessionOf(state.value.turn)
        if (!id || !dispatch({ type: 'stop' })) return
        await window.api.stopInterview(id).catch(() => {})
    }

    /** Back to a blank, never-started state. Clears at once; main's stop finishes after. */
    async function reset() {
        const stopping = stop()
        dispatch({ type: 'reset' })
        sessionIds.value = []
        await stopping
    }

    // Main closes the session before the transcript changes, so no late write undoes it.
    /** On Save: the transcript is kept as history for the saved item `itemId`, or its section (null). */
    async function finish(itemId: string | null) {
        const id = state.value.transcriptId
        if (id) await window.api.finishInterview(id, itemId).catch(() => {})
        await reset()
    }

    /**
     * On a new item's Save changes: back to never-started, its transcript left open in main.
     * Returns that transcript's id, for the card's Save to finish or its Cancel to delete.
     */
    async function end() {
        const id = state.value.transcriptId
        await reset()
        return id
    }

    /** On Discard: the transcript is deleted. */
    async function discard() {
        const id = state.value.transcriptId
        if (id) await window.api.deleteInterview(id).catch(() => {})
        await reset()
    }

    onScopeDispose(() => void stop())

    const turn = computed(() => state.value.turn)
    return {
        status: computed(() => statusOf(turn.value)),
        sessionIds,
        messages: computed(() => state.value.messages),
        workingCopy: computed(() => state.value.workingCopy),
        startCopy: computed(() => state.value.startCopy),
        changed: computed(() => state.value.changed),
        error: computed(() => state.value.error),
        /** The error showing is one signing in again would fix (sc-391). */
        signInNeeded: computed(
            () => state.value.error !== null && state.value.error === state.value.signInError,
        ),
        updating: computed(() => {
            return replyOf(turn.value)?.updating ?? false
        }),
        usage: computed(() => state.value.usage),
        start,
        restore,
        resume,
        send,
        edit,
        syncForm,
        stop,
        reset,
        finish,
        end,
        discard,
    }
}

export type Interview = ReturnType<typeof useInterview>
