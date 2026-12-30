// The wheel over a tab strip: it glides, adds up, stops at the ends and yields to other scrolling.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { scrollSideways } from '../../../src/composables/sidewaysWheel'

const END = 300
let reduced = false
let row: HTMLElement

beforeEach(() => {
    vi.useFakeTimers({
        toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    })
    reduced = false
    vi.stubGlobal('matchMedia', () => ({ matches: reduced }))
    row = document.createElement('div')
    Object.defineProperties(row, { scrollWidth: { value: 500 }, clientWidth: { value: 500 - END } })
    row.addEventListener('wheel', scrollSideways)
})

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

/** Turns the wheel and says whether the row took it. */
function turn(init: WheelEventInit) {
    const event = new WheelEvent('wheel', { cancelable: true, ...init })
    row.dispatchEvent(event)
    return event.defaultPrevented
}

/** Where one notch leaves the row, from its start. */
function notch() {
    turn({ deltaY: 100 })
    vi.advanceTimersByTime(1000)
    return row.scrollLeft
}

it('glides rather than jumping', () => {
    expect(turn({ deltaY: 100 })).toBe(true)
    expect(row.scrollLeft).toBe(0)

    vi.advanceTimersByTime(50)
    const midway = row.scrollLeft
    expect(midway).toBeGreaterThan(0)

    vi.advanceTimersByTime(1000)
    expect(row.scrollLeft).toBeGreaterThan(midway)
})

it('adds up notches that come before the glide ends', () => {
    const one = notch()
    row.scrollLeft = 0

    turn({ deltaY: 100 })
    vi.advanceTimersByTime(30)
    turn({ deltaY: 100 })
    vi.advanceTimersByTime(1000)

    expect(row.scrollLeft).toBeCloseTo(2 * one)
})

it('stops at the end, and leaves the wheel to what is around it from there', () => {
    turn({ deltaY: 5000 })
    // Already headed for the end, so the next notch is not its to take.
    expect(turn({ deltaY: 100 })).toBe(false)
    vi.advanceTimersByTime(2000)

    expect(row.scrollLeft).toBe(END)
    expect(turn({ deltaY: 100 })).toBe(false)
    expect(turn({ deltaY: -100 })).toBe(true)
})

it('gives way when something else scrolls the row', () => {
    turn({ deltaY: 100 })
    vi.advanceTimersByTime(30)
    row.scrollLeft = 250
    vi.advanceTimersByTime(1000)

    expect(row.scrollLeft).toBe(250)
})

it('leaves a sideways swipe to the browser', () => {
    expect(turn({ deltaX: 40, deltaY: 10 })).toBe(false)
})

it('moves at once with reduced motion', () => {
    reduced = true
    turn({ deltaY: 100 })
    expect(row.scrollLeft).toBeGreaterThan(0)
})
