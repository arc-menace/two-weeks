// The dev window's wait for a cold Vite server: it keeps asking until any answer, and gives up at the deadline (sc-555).
import { describe, expect, it } from 'vitest'
import {
    ATTEMPT_TIMEOUT_MS,
    DEV_SERVER_DEADLINE_MS,
    type DevServerDeps,
    POLL_MS,
    waitForDevServer,
} from '../../../src/main/app/devServer'

const URL = 'http://localhost:5173'

type Answer = 'refuse' | 'answer' | 'hang'

/** A fake clock that sleeps by advancing, and a server that answers per `answer`. A request the
 *  server leaves hanging holds until its timeout, so it advances the clock by that long. */
function fakeDeps(answer: (call: number) => Answer) {
    const state = { now: 0, calls: [] as { url: string; timeoutMs: number }[] }
    const timeouts = new WeakMap<AbortSignal, number>()
    const deps: DevServerDeps = {
        now: () => state.now,
        sleep: (ms) => {
            state.now += ms
            return Promise.resolve()
        },
        timeout: (ms) => {
            const signal = new AbortController().signal
            timeouts.set(signal, ms)
            return signal
        },
        fetcher: (url, { signal }) => {
            const timeoutMs = timeouts.get(signal) ?? 0
            state.calls.push({ url, timeoutMs })
            const kind = answer(state.calls.length)
            if (kind === 'answer') return Promise.resolve({ status: 404 })
            if (kind === 'hang') state.now += timeoutMs
            return Promise.reject(new TypeError('fetch failed'))
        },
    }
    return { deps, state }
}

describe('waitForDevServer', () => {
    it('resolves once the server answers, after refusals', async () => {
        const { deps, state } = fakeDeps((call) => (call < 3 ? 'refuse' : 'answer'))
        await waitForDevServer(URL, deps)
        expect(state.calls.map((c) => c.url)).toEqual([URL, URL, URL])
        expect(state.now).toBe(2 * POLL_MS)
    })

    it('rejects naming the url once the deadline passes', async () => {
        const { deps, state } = fakeDeps(() => 'refuse')
        await expect(waitForDevServer(URL, deps, 3_000)).rejects.toThrow(
            `The dev server at ${URL} didn't answer within 3s.`,
        )
        expect(state.calls.length).toBeGreaterThan(1)
        expect(state.now).toBeLessThan(3_000)
    })

    it('caps a hanging request at the attempt timeout and never runs past the deadline', async () => {
        const { deps, state } = fakeDeps(() => 'hang')
        await expect(waitForDevServer(URL, deps)).rejects.toThrow()
        expect(state.calls[0]!.timeoutMs).toBe(ATTEMPT_TIMEOUT_MS)
        expect(Math.max(...state.calls.map((c) => c.timeoutMs))).toBe(ATTEMPT_TIMEOUT_MS)
        expect(state.now).toBeLessThanOrEqual(DEV_SERVER_DEADLINE_MS)
    })
})
