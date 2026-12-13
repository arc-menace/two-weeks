// The slow-machine simulation's state and effects (docs/renderer.md). Fake timers stand in for
// the waits, and Math.random is pinned so the jitter and Flaky's failures are predictable.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WebContents } from 'electron'
import {
    applyCpuThrottle,
    getDevThrottle,
    networkDelay,
    replyDelay,
    resetDevThrottle,
    setDevThrottle,
} from '../../../src/main/app/devThrottle'
import { siteFetch } from '../../../src/main/http'
import { DEFAULT_DEV_THROTTLE } from '../../../src/shared/devThrottle'

/** Settles as soon as the promise does, so a test can see whether it is still pending. */
function track(promise: Promise<unknown>) {
    const state = { settled: false, error: undefined as unknown }
    promise.then(
        () => (state.settled = true),
        (err: unknown) => {
            state.settled = true
            state.error = err
        },
    )
    return state
}

beforeEach(() => {
    vi.useFakeTimers()
    // 0.5 is jitter's midpoint, so a delay lands on its stated amount.
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
})

afterEach(() => {
    resetDevThrottle()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

describe('state', () => {
    it('starts with everything off at the default amounts', () => {
        expect(getDevThrottle()).toEqual(DEFAULT_DEV_THROTTLE)
    })

    it('hands out copies, so a caller cannot change it in place', () => {
        getDevThrottle().data.on = true
        expect(getDevThrottle().data.on).toBe(false)
    })

    it('keeps each valid field and returns what it kept', () => {
        const kept = setDevThrottle({
            data: { on: true, level: '3 s' },
            network: { on: true, level: 'Offline' },
            cpu: { on: false, level: '20×' },
        })
        expect(kept).toEqual({
            data: { on: true, level: '3 s' },
            network: { on: true, level: 'Offline' },
            cpu: { on: false, level: '20×' },
        })
        expect(getDevThrottle()).toEqual(kept)
    })

    it('ignores a level not in the option, a non-boolean switch and missing options', () => {
        setDevThrottle({ data: { on: true, level: '3 s' } })
        const kept = setDevThrottle({ data: { on: 'yes', level: '10 s' }, cpu: { level: 6 } })
        expect(kept.data).toEqual({ on: true, level: '3 s' })
        expect(kept.cpu).toEqual(DEFAULT_DEV_THROTTLE.cpu)
        expect(kept.network).toEqual(DEFAULT_DEV_THROTTLE.network)
    })

    it('treats null as no change', () => {
        expect(setDevThrottle(null)).toEqual(DEFAULT_DEV_THROTTLE)
    })
})

describe('slow data', () => {
    it('adds no wait while off', () => {
        expect(replyDelay('company:getAll')).toBeNull()
    })

    it('waits the chosen amount before a reply', async () => {
        setDevThrottle({ data: { on: true, level: '1 s' } })
        const reply = track(replyDelay('company:getAll')!)
        await vi.advanceTimersByTimeAsync(999)
        expect(reply.settled).toBe(false)
        await vi.advanceTimersByTimeAsync(1)
        expect(reply.settled).toBe(true)
    })

    it.each([
        [0, 500],
        [0.999, 1499],
    ])('varies by up to half either way (random %d waits %d ms)', async (random, ms) => {
        vi.mocked(Math.random).mockReturnValue(random)
        setDevThrottle({ data: { on: true, level: '1 s' } })
        const reply = track(replyDelay('company:getAll')!)
        await vi.advanceTimersByTimeAsync(ms - 1)
        expect(reply.settled).toBe(false)
        await vi.advanceTimersByTimeAsync(1)
        expect(reply.settled).toBe(true)
    })

    it("leaves the panel's own and the window's channels quick", () => {
        setDevThrottle({ data: { on: true, level: '3 s' } })
        expect(replyDelay('dev:setThrottle')).toBeNull()
        expect(replyDelay('window:setTitleBarOverlay')).toBeNull()
    })
})

describe('slow network', () => {
    it('adds no wait while off', () => {
        expect(networkDelay()).toBeNull()
    })

    it('waits about the chosen amount', async () => {
        setDevThrottle({ network: { on: true, level: '8 s' } })
        const wait = track(networkDelay()!)
        await vi.advanceTimersByTimeAsync(7999)
        expect(wait.settled).toBe(false)
        await vi.advanceTimersByTimeAsync(1)
        expect(wait).toEqual({ settled: true, error: undefined })
    })

    it("fails like Node's fetch does when offline", async () => {
        setDevThrottle({ network: { on: true, level: 'Offline' } })
        const wait = track(networkDelay()!)
        await vi.advanceTimersByTimeAsync(200)
        expect(wait.error).toBeInstanceOf(TypeError)
        expect((wait.error as Error).message).toBe('fetch failed')
    })

    it.each([
        [0.3, 'fails'],
        [0.5, 'passes'],
    ])('Flaky with random %d %s after its wait', async (random, outcome) => {
        vi.mocked(Math.random).mockReturnValue(random)
        setDevThrottle({ network: { on: true, level: 'Flaky' } })
        const wait = track(networkDelay()!)
        await vi.advanceTimersByTimeAsync(4000)
        expect(wait.settled).toBe(true)
        expect(wait.error instanceof TypeError).toBe(outcome === 'fails')
    })

    it('stops waiting when the request is cancelled', async () => {
        setDevThrottle({ network: { on: true, level: '8 s' } })
        const controller = new AbortController()
        const wait = track(networkDelay(controller.signal)!)
        controller.abort()
        await vi.advanceTimersByTimeAsync(0)
        expect((wait.error as Error).name).toBe('AbortError')
    })

    it('rejects at once for a request already cancelled', async () => {
        setDevThrottle({ network: { on: true, level: '2 s' } })
        await expect(networkDelay(AbortSignal.abort())).rejects.toMatchObject({
            name: 'AbortError',
        })
    })
})

describe('siteFetch', () => {
    it('calls fetch without a wait while the network is quick', async () => {
        const fetch = vi.fn(() => Promise.resolve(new Response('ok')))
        vi.stubGlobal('fetch', fetch)
        void siteFetch('https://example.com')
        await vi.advanceTimersByTimeAsync(0)
        expect(fetch).toHaveBeenCalledOnce()
    })

    it('calls fetch only after the slow network wait', async () => {
        const fetch = vi.fn(() => Promise.resolve(new Response('ok')))
        vi.stubGlobal('fetch', fetch)
        setDevThrottle({ network: { on: true, level: '2 s' } })
        const response = siteFetch('https://example.com')
        await vi.advanceTimersByTimeAsync(1999)
        expect(fetch).not.toHaveBeenCalled()
        await vi.advanceTimersByTimeAsync(1)
        await response
        expect(fetch).toHaveBeenCalledOnce()
    })

    it('never calls fetch while offline', async () => {
        const fetch = vi.fn()
        vi.stubGlobal('fetch', fetch)
        setDevThrottle({ network: { on: true, level: 'Offline' } })
        const response = track(siteFetch('https://example.com'))
        await vi.advanceTimersByTimeAsync(200)
        expect(response.error).toBeInstanceOf(TypeError)
        expect(fetch).not.toHaveBeenCalled()
    })
})

describe('slow CPU', () => {
    function fakeContents() {
        let attached = false
        const listeners: Record<string, () => void> = {}
        const debuggee = {
            isAttached: () => attached,
            attach: vi.fn(() => {
                attached = true
            }),
            detach: vi.fn(() => {
                attached = false
            }),
            sendCommand: vi.fn(() => Promise.resolve({})),
        }
        const on = vi.fn((event: string, listener: () => void) => {
            listeners[event] = listener
        })
        return {
            contents: { debugger: debuggee, on } as unknown as WebContents,
            debuggee,
            on,
            listeners,
        }
    }

    it('attaches the debugger and sets the chosen rate', async () => {
        const { contents, debuggee } = fakeContents()
        setDevThrottle({ cpu: { on: true, level: '20×' } })
        await applyCpuThrottle(contents)
        expect(debuggee.attach).toHaveBeenCalledWith('1.3')
        expect(debuggee.sendCommand).toHaveBeenCalledWith('Emulation.setCPUThrottlingRate', {
            rate: 20,
        })
    })

    it('re-applies after each load, listening only once', async () => {
        const { contents, debuggee, on, listeners } = fakeContents()
        setDevThrottle({ cpu: { on: true, level: '4×' } })
        await applyCpuThrottle(contents)
        await applyCpuThrottle(contents)
        expect(on).toHaveBeenCalledOnce()
        debuggee.sendCommand.mockClear()
        listeners['did-finish-load']?.()
        await vi.advanceTimersByTimeAsync(0)
        expect(debuggee.sendCommand).toHaveBeenCalledWith('Emulation.setCPUThrottlingRate', {
            rate: 4,
        })
    })

    it('detaches when turned off, which clears the throttle', async () => {
        const { contents, debuggee } = fakeContents()
        setDevThrottle({ cpu: { on: true } })
        await applyCpuThrottle(contents)
        setDevThrottle({ cpu: { on: false } })
        await applyCpuThrottle(contents)
        expect(debuggee.detach).toHaveBeenCalledOnce()
    })

    it('leaves a window it never throttled alone', async () => {
        const { contents, debuggee } = fakeContents()
        await applyCpuThrottle(contents)
        expect(debuggee.attach).not.toHaveBeenCalled()
        expect(debuggee.detach).not.toHaveBeenCalled()
    })
})
