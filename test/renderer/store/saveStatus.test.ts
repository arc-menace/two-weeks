// The Settings header's "Saving…"/"Saved" line. A burst of writes shows "Saving…"
// for at least MIN_SAVING_MS, then "Saved" for SAVED_MS unless any write failed.
import { createPinia, getActivePinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MIN_SAVING_MS, SAVED_MS, useSaveStatusStore } from '../../../src/store/saveStatus'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

beforeEach(() => {
    vi.useFakeTimers()
})
afterEach(() => {
    vi.useRealTimers()
})

function deferred<T = void>() {
    let resolve!: (value: T) => void
    let reject!: (err: Error) => void
    const promise = new Promise<T>((res, rej) => {
        resolve = res
        reject = rej
    })
    return { promise, resolve, reject }
}

it('starts idle', () => {
    expect(useSaveStatusStore().state).toBe('idle')
})

describe('one write', () => {
    it('a fast one holds "saving" for the minimum, then shows "saved" for its window', async () => {
        const store = useSaveStatusStore()

        await store.track(Promise.resolve())
        expect(store.state).toBe('saving')

        vi.advanceTimersByTime(MIN_SAVING_MS - 1)
        expect(store.state).toBe('saving')
        vi.advanceTimersByTime(1)
        expect(store.state).toBe('saved')

        vi.advanceTimersByTime(SAVED_MS - 1)
        expect(store.state).toBe('saved')
        vi.advanceTimersByTime(1)
        expect(store.state).toBe('idle')
    })

    it('a slow one shows "saved" as soon as it lands', async () => {
        const store = useSaveStatusStore()
        const write = deferred()

        const tracked = store.track(write.promise)
        expect(store.state).toBe('saving')
        vi.advanceTimersByTime(MIN_SAVING_MS + 100)
        write.resolve()
        await tracked

        expect(store.holding).toBe(false)
        expect(store.state).toBe('saved')
    })

    it("returns the write's value", async () => {
        const store = useSaveStatusStore()

        expect(await store.track(Promise.resolve(42))).toBe(42)
    })

    it('a failed one rethrows and ends idle, never "saved"', async () => {
        const store = useSaveStatusStore()

        await expect(store.track(Promise.reject(new Error('db down')))).rejects.toThrow('db down')
        expect(store.state).toBe('saving')

        vi.advanceTimersByTime(MIN_SAVING_MS)
        expect(store.state).toBe('idle')
        vi.advanceTimersByTime(SAVED_MS)
        expect(store.state).toBe('idle')
    })

    it('a slow failed one ends idle as soon as it lands', async () => {
        const store = useSaveStatusStore()
        const write = deferred()

        const tracked = store.track(write.promise)
        vi.advanceTimersByTime(MIN_SAVING_MS + 100)
        write.reject(new Error('db down'))
        await expect(tracked).rejects.toThrow('db down')

        expect(store.state).toBe('idle')
    })
})

describe('a burst of writes', () => {
    it('stays "saving" until the last lands, with the minimum counted from the first', async () => {
        const store = useSaveStatusStore()
        const [first, second] = [deferred(), deferred()]

        const a = store.track(first.promise)
        vi.advanceTimersByTime(MIN_SAVING_MS / 2)
        const b = store.track(second.promise)
        first.resolve()
        await a
        expect(store.state).toBe('saving')

        vi.advanceTimersByTime(MIN_SAVING_MS / 2)
        second.resolve()
        await b
        expect(store.state).toBe('saved')
    })

    it('one failure keeps the whole burst from showing "saved"', async () => {
        const store = useSaveStatusStore()
        const [failing, ok] = [deferred(), deferred()]

        const a = store.track(failing.promise)
        const b = store.track(ok.promise)
        failing.reject(new Error('db down'))
        await expect(a).rejects.toThrow()
        ok.resolve()
        await b

        vi.advanceTimersByTime(MIN_SAVING_MS + SAVED_MS)
        expect(store.state).toBe('idle')
        expect(store.showSaved).toBe(false)
    })

    it('a write that lands early does not show "saved" while a later one fails', async () => {
        const store = useSaveStatusStore()
        const [ok, failing] = [deferred(), deferred()]

        const a = store.track(ok.promise)
        const b = store.track(failing.promise)
        ok.resolve()
        await a
        vi.advanceTimersByTime(MIN_SAVING_MS + 100)
        failing.reject(new Error('db down'))
        await expect(b).rejects.toThrow()

        expect(store.state).toBe('idle')
    })

    it('the next burst after a failure can show "saved" again', async () => {
        const store = useSaveStatusStore()
        await expect(store.track(Promise.reject(new Error('db down')))).rejects.toThrow()
        vi.advanceTimersByTime(MIN_SAVING_MS)

        await store.track(Promise.resolve())
        vi.advanceTimersByTime(MIN_SAVING_MS)

        expect(store.state).toBe('saved')
    })

    it('a write during the hold cancels it, so a later failure is not shown as "saved"', async () => {
        const store = useSaveStatusStore()
        await store.track(Promise.resolve())
        vi.advanceTimersByTime(MIN_SAVING_MS / 5)

        const write = deferred()
        const tracked = store.track(write.promise)
        vi.advanceTimersByTime(MIN_SAVING_MS)
        write.reject(new Error('db down'))
        await expect(tracked).rejects.toThrow()

        expect(store.state).toBe('idle')
    })

    it('a write while "saved" shows takes it back to "saving"', async () => {
        const store = useSaveStatusStore()
        await store.track(Promise.resolve())
        vi.advanceTimersByTime(MIN_SAVING_MS)
        expect(store.state).toBe('saved')

        const write = deferred()
        const tracked = store.track(write.promise)
        expect(store.state).toBe('saving')
        expect(store.showSaved).toBe(false)

        write.resolve()
        await tracked
        vi.advanceTimersByTime(MIN_SAVING_MS)
        expect(store.state).toBe('saved')
    })
})

describe('saved', () => {
    it('acts as a write that landed at once', async () => {
        const store = useSaveStatusStore()

        store.saved()
        expect(store.state).toBe('saving')

        await vi.advanceTimersByTimeAsync(MIN_SAVING_MS - 1)
        expect(store.state).toBe('saving')
        await vi.advanceTimersByTimeAsync(1)
        expect(store.state).toBe('saved')
    })
})

describe('flashSaved', () => {
    it('restarts the "saved" window when called again', () => {
        const store = useSaveStatusStore()

        store.flashSaved()
        vi.advanceTimersByTime(SAVED_MS - 500)
        store.flashSaved()
        vi.advanceTimersByTime(SAVED_MS - 1)
        expect(store.state).toBe('saved')

        vi.advanceTimersByTime(1)
        expect(store.state).toBe('idle')
    })
})

describe('timers belong to their own store', () => {
    it("a timer from an earlier test's store does not make its pinia active again (sc-728)", async () => {
        const earlier = useSaveStatusStore()
        await earlier.track(Promise.resolve())
        const next = createPinia()
        setActivePinia(next)

        vi.advanceTimersByTime(MIN_SAVING_MS + SAVED_MS)

        expect(getActivePinia()).toBe(next)
    })

    it("a later test's store keeps its own timers", async () => {
        const earlier = useSaveStatusStore()
        await earlier.track(Promise.resolve())
        setActivePinia(createPinia())
        const later = useSaveStatusStore()

        await later.track(Promise.resolve())
        vi.advanceTimersByTime(MIN_SAVING_MS)

        expect(earlier.state).toBe('saved')
        expect(later.state).toBe('saved')
    })
})
