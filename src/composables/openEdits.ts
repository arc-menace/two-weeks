// Which saved journal items have an edit draft open, page-wide, so resume import can hold off (sc-397):
// saving a draft opened before the import would write its old values back over the import's.
import { computed, getCurrentScope, onScopeDispose, reactive, watch, type Ref } from 'vue'

const open = reactive(new Set<symbol>())

/** True while any registered draft is open. */
export const hasOpenEdit = computed(() => open.size > 0)

/** Counts `draft` as open while it is non-null, until the owning component unmounts. */
export function trackOpenEdit(draft: Ref<unknown>) {
    const key = Symbol('open edit')
    watch(
        () => draft.value !== null,
        (isOpen) => (isOpen ? open.add(key) : open.delete(key)),
        // Sync, so a Save clicked in the same tick as an edit opens still sees it.
        { immediate: true, flush: 'sync' },
    )
    // A draft left open when its item unmounts (deleted, page left) can no longer be saved.
    if (getCurrentScope()) onScopeDispose(() => open.delete(key))
}
