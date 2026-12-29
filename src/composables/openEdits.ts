// Which saved journal items have an edit draft open, page-wide, so resume import can hold off (sc-397):
// saving a draft opened before the import would write its old values back over the import's.
import { computed, getCurrentScope, onScopeDispose, shallowReactive, watch, type Ref } from 'vue'

/** An unfinished interview, with what resume import needs to name it and clear it from its own dialog. */
export type OpenInterview = {
    /** Unique on the page. */
    key: string
    /** What it is about: "Engineer at Acme", a school, "Outside work". */
    label: Ref<string>
    /** The user has said something a discard would lose. */
    answered: Ref<boolean>
    /** Shows its dialog. */
    resume: () => void
    discard: () => Promise<void>
}

/** Each open draft; null for a form, which only its own Save or Cancel can close. */
const open = shallowReactive(new Map<symbol, OpenInterview | null>())

/** True while any registered draft is open. */
export const hasOpenEdit = computed(() => open.size > 0)

/** True while one of them is an edit form rather than an interview. */
export const hasOpenForm = computed(() => [...open.values()].includes(null))

export const openInterviews = computed(() => [...open.values()].filter((i) => i !== null))

/**
 * Counts `draft` as open while it is non-null, until the owning component unmounts.
 * `interview` says the draft is an interview's rather than a form's.
 */
export function trackOpenEdit(draft: Ref<unknown>, interview: OpenInterview | null = null) {
    const key = Symbol('open edit')
    watch(
        () => draft.value !== null,
        (isOpen) => (isOpen ? open.set(key, interview) : open.delete(key)),
        // Sync, so a Save clicked in the same tick as an edit opens still sees it.
        { immediate: true, flush: 'sync' },
    )
    // A draft left open when its item unmounts (deleted, page left) can no longer be saved.
    if (getCurrentScope()) onScopeDispose(() => open.delete(key))
}
