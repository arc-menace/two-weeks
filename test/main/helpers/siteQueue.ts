// The site queue (main/http.ts) is module state. Tests run it empty and unspaced, so a local server
// hit twice doesn't wait; tests about spacing and holds set their own timing.
import { configureSiteQueue, resetSiteQueue } from '../../../src/main/http'

const UNSPACED = { pageSpacingMs: 0, lightSpacingMs: 0, defaultHoldMs: 0 }

export function unspacedSiteQueue() {
    resetSiteQueue()
    configureSiteQueue(UNSPACED)
}

/** A suite that calls vi.resetModules() gets a fresh http module, spaced again until this runs. */
export async function unspaceFreshSiteQueue() {
    const http = await import('../../../src/main/http')
    http.resetSiteQueue()
    http.configureSiteQueue(UNSPACED)
}
