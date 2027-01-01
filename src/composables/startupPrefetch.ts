// When App.vue starts fetching the other pages' chunks. Apart from it, so the rule is tested without mounting the app.
import { watch, type Ref } from 'vue'

export type StartupPhase = 'loading' | 'revealing' | 'ready' | 'failed'

/**
 * Calls `prefetch` once, when the data is in and the splash's logo has stopped moving: the chunks then
 * compete with neither, and the splash's hold after is idle. Never after a failed start.
 */
export function prefetchAfterStartup(
    startup: Ref<StartupPhase>,
    logoRevealed: Ref<boolean>,
    prefetch: () => void,
) {
    watch(
        () => logoRevealed.value && (startup.value === 'revealing' || startup.value === 'ready'),
        (canPrefetch) => canPrefetch && prefetch(),
        { once: true, flush: 'sync' },
    )
}
