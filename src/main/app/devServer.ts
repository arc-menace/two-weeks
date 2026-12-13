// Dev only: Electron's main process can reach the window before Vite's dev server has cold-booted
// (its dep pre-bundle alone takes ~14s, structure.md), so the window waits for the server to answer.

/** Longer than a cold start with a fresh dep pre-bundle; past it the server isn't coming. */
export const DEV_SERVER_DEADLINE_MS = 60_000
export const POLL_MS = 250
// A server that accepted the connection but hangs shouldn't eat the whole deadline in one try.
export const ATTEMPT_TIMEOUT_MS = 2_000

/** What the wait reaches outside itself, passed in so tests can stand in for the network and the clock. */
export interface DevServerDeps {
    fetcher: (url: string, init: { signal: AbortSignal }) => Promise<unknown>
    /** A signal that aborts after `ms`, like `AbortSignal.timeout`. */
    timeout: (ms: number) => AbortSignal
    now: () => number
    sleep: (ms: number) => Promise<unknown>
}

export const DEV_SERVER_DEPS: DevServerDeps = {
    fetcher: fetch,
    timeout: (ms) => AbortSignal.timeout(ms),
    now: () => performance.now(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}

/** Resolves once `url` answers with any HTTP response; rejects past the deadline. */
export async function waitForDevServer(
    url: string,
    deps: DevServerDeps = DEV_SERVER_DEPS,
    deadlineMs = DEV_SERVER_DEADLINE_MS,
): Promise<void> {
    const deadline = deps.now() + deadlineMs
    for (;;) {
        const left = deadline - deps.now()
        try {
            await deps.fetcher(url, {
                // Whole milliseconds: AbortSignal.timeout throws on a fraction.
                signal: deps.timeout(Math.max(1, Math.ceil(Math.min(ATTEMPT_TIMEOUT_MS, left)))),
            })
            return
        } catch {
            // Refused or timed out: the server isn't listening yet.
        }
        if (deps.now() + POLL_MS >= deadline)
            throw new Error(`The dev server at ${url} didn't answer within ${deadlineMs / 1000}s.`)
        await deps.sleep(POLL_MS)
    }
}
