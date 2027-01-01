// The shared clock: one value for everyone, ticking while anyone uses it and
// catching up when the window regains focus.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { catchUpNow, useNow } from '../../../src/composables/now'

const START = new Date(2026, 9, 14, 23, 59)

beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(START)
})

afterEach(() => {
    vi.useRealTimers()
})

function use() {
    const scope = effectScope()
    const now = scope.run(useNow)!
    return { now, stop: () => scope.stop() }
}

describe('useNow', () => {
    it('reads the time when first used', () => {
        const { now, stop } = use()
        expect(now.value).toEqual(START)
        stop()
    })

    it('ticks past midnight within a minute', () => {
        const { now, stop } = use()
        vi.advanceTimersByTime(60_000)
        expect(now.value.getDate()).toBe(15)
        stop()
    })

    it('catches up on window focus', () => {
        const { now, stop } = use()
        vi.setSystemTime(new Date(2026, 9, 15, 9))
        window.dispatchEvent(new Event('focus'))
        expect(now.value.getHours()).toBe(9)
        stop()
    })

    it('keeps its value on a focus within the minute it shows, so an alt-tab redraws nothing', () => {
        const { now, stop } = use()
        const before = now.value
        vi.setSystemTime(new Date(2026, 9, 14, 23, 59, 45))
        window.dispatchEvent(new Event('focus'))
        expect(now.value).toBe(before)
        stop()
    })

    it('catches up at once to a date passed since its last tick', () => {
        const { now, stop } = use()
        const added = new Date(START.getTime() + 30_000)
        vi.setSystemTime(added)
        catchUpNow([added])
        expect(now.value).toEqual(added)
        stop()
    })

    it('stays put for a date it is already past, or one still to come', () => {
        const { now, stop } = use()
        const before = now.value
        vi.setSystemTime(START.getTime() + 30_000)
        catchUpNow([START, new Date(START.getTime() + 31_000)])
        expect(now.value).toBe(before)
        stop()
    })

    it('catches up on a focus in another minute, also an earlier one', () => {
        const { now, stop } = use()
        vi.setSystemTime(new Date(2026, 9, 14, 23, 58, 30))
        window.dispatchEvent(new Event('focus'))
        expect(now.value.getMinutes()).toBe(58)
        stop()
    })

    it('gives every user the same value', () => {
        const a = use()
        const b = use()
        vi.advanceTimersByTime(60_000)
        expect(a.now.value).toBe(b.now.value)
        a.stop()
        b.stop()
    })

    it('stops ticking once nobody uses it', () => {
        const { now, stop } = use()
        stop()
        const before = now.value
        vi.advanceTimersByTime(120_000)
        expect(now.value).toBe(before)
    })
})
