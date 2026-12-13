// What main's updater last found (sc-134, shared/appUpdate.ts), and its two actions, for the sidebar
// and Settings > About.
import { computed, onMounted, onUnmounted, shallowRef } from 'vue'
import type { UpdateState } from '../shared/appUpdate'
import { requestValue, useRequest } from './request'

/** Subscribed while the component is mounted. `state` is null until main has answered. */
export function useAppUpdate() {
    const read = useRequest<UpdateState>()
    const pushed = shallowRef<UpdateState | null>(null)
    onUnmounted(window.api.onUpdateStateChanged((next) => (pushed.value = next)))
    onMounted(() => void read.run(undefined, () => window.api.getUpdateState()))
    // A push is newer than the first read, whichever lands first.
    const state = computed(() => pushed.value ?? requestValue(read.state.value))

    return {
        state,
        /** A failure arrives as the 'failed' state, and main logs its cause. */
        check: () => void window.api.checkForUpdates().catch(() => {}),
        install: () => void window.api.installUpdate().catch(() => {}),
    }
}
