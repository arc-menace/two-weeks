// Drives the Settings header's "Saving…"/"Saved" line (sc-162). Store actions
// wrap their writes in track(), so any section built on them shows it for free.
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

export type SaveState = 'idle' | 'saving' | 'saved'

export const SAVED_MS = 2000
/** Local writes finish in a few ms, too fast to read "Saving…" without a flicker. */
export const MIN_SAVING_MS = 500

// A setup store, unlike the rest, so its timers belong to one store and call its
// functions unwrapped: a wrapped action would make its pinia active again (sc-728).
export const useSaveStatusStore = defineStore('saveStatus', () => {
    const inFlight = ref(0)
    /** Writes are done but "Saving…" hasn't shown for MIN_SAVING_MS yet. */
    const holding = ref(false)
    /** A write in the current burst failed, so it never ends in "Saved". */
    const failed = ref(false)
    const showSaved = ref(false)

    let savedTimer: ReturnType<typeof setTimeout> | undefined
    let holdTimer: ReturnType<typeof setTimeout> | undefined
    let burstStart = 0

    const state = computed((): SaveState => {
        if (inFlight.value || holding.value) return 'saving'
        return showSaved.value ? 'saved' : 'idle'
    })

    async function track<T>(write: Promise<T>): Promise<T> {
        if (!inFlight.value && !holding.value) {
            failed.value = false
            burstStart = Date.now()
        }
        inFlight.value++
        holding.value = false
        showSaved.value = false
        clearTimeout(holdTimer)
        clearTimeout(savedTimer)
        try {
            return await write
        } catch (err) {
            failed.value = true
            throw err
        } finally {
            inFlight.value--
            if (!inFlight.value) endBurst()
        }
    }

    function endBurst() {
        const remaining = MIN_SAVING_MS - (Date.now() - burstStart)
        if (remaining > 0) {
            holding.value = true
            holdTimer = setTimeout(() => {
                holding.value = false
                if (!failed.value) flashSaved()
            }, remaining)
        } else if (!failed.value) {
            flashSaved()
        }
    }

    /** For a write that finishes with no promise to track. */
    function saved() {
        void track(Promise.resolve())
    }

    function flashSaved() {
        showSaved.value = true
        clearTimeout(savedTimer)
        savedTimer = setTimeout(() => (showSaved.value = false), SAVED_MS)
    }

    return { inFlight, holding, failed, showSaved, state, track, saved, flashSaved }
})
