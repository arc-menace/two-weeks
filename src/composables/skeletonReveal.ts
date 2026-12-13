// When a skeleton becomes visible, and how long it then has to stay. A skeleton that flashes for a
// frame reads as flicker, so it shows only after REVEAL_DELAY_MS, and once seen it stays up for
// MIN_VISIBLE_MS. The delay is a CSS animation on opacity, which the compositor keeps running while a
// page's first render holds the main thread, so a slow render still gets its skeleton.
import { onUnmounted } from 'vue'
import { readStored, storedRecord, writeStored } from './persisted'

/** Below this a skeleton is never seen, so a page that renders faster needs none. */
export const REVEAL_DELAY_MS = 100
export const MIN_VISIBLE_MS = 300
// A skeleton replaced by another in the same patch (the page's by the editor's) keeps its timing,
// so it shows at once if that one was showing.
const CHAIN_GAP_MS = 50

let startedAt = 0
let mounted = 0
let lastGoneAt = -Infinity

/** Joins the current skeleton run, or starts one; the style places this skeleton on its timing. */
export function useSkeletonReveal() {
    const now = performance.now()
    if (mounted === 0 && now - lastGoneAt > CHAIN_GAP_MS) startedAt = now
    mounted++
    onUnmounted(() => {
        mounted--
        lastGoneAt = performance.now()
    })
    // Negative once the run is under way, so a skeleton joining a run that is showing shows at once.
    return { animationDelay: `${startedAt + REVEAL_DELAY_MS - now}ms` }
}

/** How long a skeleton must stay before its content replaces it: none if it isn't showing yet. */
export function revealHold(now = performance.now()): number {
    const visibleAt = startedAt + REVEAL_DELAY_MS
    if (mounted === 0 || now < visibleAt) return 0
    return Math.max(0, visibleAt + MIN_VISIBLE_MS - now)
}

// Each page's last first-render time on this machine, so a fast one mounts without a skeleton.
const RENDER_TIMES_KEY = 'pageRenderTimes'

const renderTimes = (stored: unknown) =>
    Object.fromEntries(
        Object.entries(storedRecord(stored)).filter(([, ms]) => typeof ms === 'number'),
    ) as Record<string, number>

export function rendersFast(page: string): boolean {
    const ms = readStored(RENDER_TIMES_KEY, renderTimes)[page]
    return ms !== undefined && ms < REVEAL_DELAY_MS
}

/** Forgets every page's time, so each first visit shows its skeleton and is timed again. */
export function clearRenderTimes() {
    writeStored(RENDER_TIMES_KEY, {})
}

export function recordRenderTime(page: string, ms: number) {
    writeStored(RENDER_TIMES_KEY, { ...readStored(RENDER_TIMES_KEY, renderTimes), [page]: ms })
}
