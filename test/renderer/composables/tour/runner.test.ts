// The tour runner's rules with a fake reveal: which stop shows, what a missing stop
// does in each direction, and that a newer move or End beats a slower reveal (sc-124).
import { describe, expect, it, vi } from 'vitest'
import { createTour } from '../../../../src/composables/tour/runner'
import type { TourStep } from '../../../../src/composables/tour/steps'

const step = (target: string): TourStep => ({ target, route: '/', title: target, body: target })

/** A tour over `targets` where only `present` stops have an element. */
function tourOver(targets: string[], present: string[] = targets) {
    const elements = new Map(present.map((t) => [t, document.createElement('div')]))
    const revealed: string[] = []
    const tour = createTour({
        steps: () => targets.map(step),
        reveal: (s) => {
            revealed.push(s.target)
            return Promise.resolve(elements.get(s.target) ?? null)
        },
    })
    return { tour, elements, revealed }
}

/** A reveal per call that waits until the test resolves it. */
function manualReveal(targets: string[]) {
    const pending: { target: string; resolve: (el: HTMLElement | null) => void }[] = []
    const tour = createTour({
        steps: () => targets.map(step),
        reveal: (s) => new Promise((resolve) => pending.push({ target: s.target, resolve })),
    })
    return { tour, pending }
}

const shown = (tour: ReturnType<typeof createTour>) => tour.step.value?.target ?? null

describe('start', () => {
    it('shows the first stop', async () => {
        const { tour, elements } = tourOver(['a', 'b'])
        await tour.start()
        expect(shown(tour)).toBe('a')
        expect(tour.target.value).toBe(elements.get('a'))
        expect(tour.active.value).toBe(true)
    })

    it('skips stops whose element never shows up', async () => {
        const { tour } = tourOver(['a', 'b', 'c'], ['c'])
        await tour.start()
        expect(shown(tour)).toBe('c')
        expect(tour.index.value).toBe(2)
    })

    it('ends at once when no stop shows up', async () => {
        const { tour } = tourOver(['a', 'b'], [])
        await tour.start()
        expect(tour.active.value).toBe(false)
        expect(tour.count.value).toBe(0)
    })

    it('starts over from the first stop when already running', async () => {
        const { tour } = tourOver(['a', 'b'])
        await tour.start()
        await tour.next()
        await tour.start()
        expect(shown(tour)).toBe('a')
    })
})

describe('next', () => {
    it('moves to the following stop', async () => {
        const { tour } = tourOver(['a', 'b'])
        await tour.start()
        await tour.next()
        expect(shown(tour)).toBe('b')
        expect(tour.isLast.value).toBe(true)
    })

    it('skips a missing stop', async () => {
        const { tour } = tourOver(['a', 'b', 'c'], ['a', 'c'])
        await tour.start()
        await tour.next()
        expect(shown(tour)).toBe('c')
    })

    it('ends the tour from the last stop', async () => {
        const { tour } = tourOver(['a', 'b'])
        await tour.start()
        await tour.next()
        await tour.next()
        expect(tour.active.value).toBe(false)
        expect(tour.target.value).toBeNull()
    })

    it('ends the tour when every later stop is missing', async () => {
        const { tour } = tourOver(['a', 'b', 'c'], ['a'])
        await tour.start()
        await tour.next()
        expect(tour.active.value).toBe(false)
    })

    it('does nothing when the tour is not running', async () => {
        const { tour, revealed } = tourOver(['a'])
        await tour.next()
        expect(revealed).toEqual([])
    })
})

describe('back', () => {
    it('moves to the stop before', async () => {
        const { tour } = tourOver(['a', 'b'])
        await tour.start()
        await tour.next()
        await tour.back()
        expect(shown(tour)).toBe('a')
    })

    it('skips a missing stop going back', async () => {
        const elements = { a: document.createElement('div'), c: document.createElement('div') }
        let bHere = true
        const tour = createTour({
            steps: () => ['a', 'b', 'c'].map(step),
            // b shows on the way forward and is gone on the way back.
            reveal: (s) =>
                Promise.resolve(
                    s.target === 'b'
                        ? bHere
                            ? document.createElement('div')
                            : null
                        : elements[s.target as 'a' | 'c'],
                ),
        })
        await tour.start()
        await tour.next()
        await tour.next()
        bHere = false
        await tour.back()
        expect(shown(tour)).toBe('a')
    })

    it('stays on the current stop when nothing earlier shows up', async () => {
        const elements = new Map([['b', document.createElement('div')]])
        let aHere = true
        const tour = createTour({
            steps: () => ['a', 'b'].map(step),
            reveal: (s) =>
                Promise.resolve(
                    s.target === 'a' && aHere
                        ? document.createElement('div')
                        : (elements.get(s.target) ?? null),
                ),
        })
        await tour.start()
        await tour.next()
        aHere = false
        await tour.back()
        expect(shown(tour)).toBe('b')
        expect(tour.active.value).toBe(true)
    })

    it('does nothing on the first stop', async () => {
        const { tour, revealed } = tourOver(['a', 'b'])
        await tour.start()
        await tour.back()
        expect(shown(tour)).toBe('a')
        expect(revealed).toEqual(['a'])
    })
})

describe('begin and finish', () => {
    function hooked(present: string[]) {
        const calls: string[] = []
        const tour = createTour({
            steps: () => {
                calls.push('steps')
                return ['a', 'b'].map(step)
            },
            reveal: (s) =>
                Promise.resolve(present.includes(s.target) ? document.createElement('div') : null),
            begin: () => {
                calls.push('begin')
            },
            finish: () => calls.push('finish'),
        })
        return { tour, calls }
    }

    it('begins before the steps are read', async () => {
        const { tour, calls } = hooked(['a', 'b'])
        await tour.start()
        expect(calls).toEqual(['begin', 'steps'])
    })

    it('finishes once when the tour ends, and not again on a second End', async () => {
        const { tour, calls } = hooked(['a', 'b'])
        await tour.start()
        tour.end()
        tour.end()
        expect(calls.filter((c) => c === 'finish')).toHaveLength(1)
    })

    it('finishes when Next runs off the last stop', async () => {
        const { tour, calls } = hooked(['a', 'b'])
        await tour.start()
        await tour.next()
        await tour.next()
        expect(calls.at(-1)).toBe('finish')
    })

    it('finishes when no stop shows up', async () => {
        const { tour, calls } = hooked([])
        await tour.start()
        expect(calls).toEqual(['begin', 'steps', 'finish'])
    })

    it('finishes the running tour before beginning again', async () => {
        const { tour, calls } = hooked(['a', 'b'])
        await tour.start()
        await tour.start()
        expect(calls).toEqual(['begin', 'steps', 'finish', 'begin', 'steps'])
    })

    it('never finishes a tour that never began', () => {
        const { tour, calls } = hooked(['a'])
        tour.end()
        expect(calls).toEqual([])
    })

    it('an End while it begins finishes once and never reads the steps', async () => {
        const calls: string[] = []
        let begun = () => {}
        const tour = createTour({
            steps: () => {
                calls.push('steps')
                return [step('a')]
            },
            reveal: () => Promise.resolve(document.createElement('div')),
            begin: () => new Promise<void>((resolve) => (begun = resolve)),
            finish: () => calls.push('finish'),
        })
        const started = tour.start()
        expect(tour.moving.value).toBe(true)
        tour.end()
        begun()
        await started
        expect(calls).toEqual(['finish'])
        expect(tour.active.value).toBe(false)
        expect(tour.moving.value).toBe(false)
    })
})

describe('overlapping moves', () => {
    it('marks the tour as moving until the reveal settles', async () => {
        const { tour, pending } = manualReveal(['a'])
        const started = tour.start()
        expect(tour.moving.value).toBe(true)
        pending[0].resolve(document.createElement('div'))
        await started
        expect(tour.moving.value).toBe(false)
    })

    it('drops a reveal that End overtook', async () => {
        const { tour, pending } = manualReveal(['a'])
        const started = tour.start()
        tour.end()
        pending[0].resolve(document.createElement('div'))
        await started
        expect(tour.active.value).toBe(false)
        expect(tour.moving.value).toBe(false)
    })

    it('keeps only the later of two quick moves', async () => {
        const { tour, pending } = manualReveal(['a', 'b', 'c'])
        const started = tour.start()
        pending[0].resolve(document.createElement('div'))
        await started
        const toB = tour.next()
        pending[1].resolve(document.createElement('div'))
        await toB

        const first = tour.next() // reveals c
        const second = tour.back() // overtakes it, back to a
        // The slower reveal lands last, and still loses.
        pending[3].resolve(document.createElement('div'))
        pending[2].resolve(document.createElement('div'))
        await Promise.all([first, second])

        expect(pending.map((p) => p.target)).toEqual(['a', 'b', 'c', 'a'])
        expect(shown(tour)).toBe('a')
        expect(tour.active.value).toBe(true)
    })
})

describe('a stop that waits for a click', () => {
    /** A tour whose first stop waits; `done` settles each wait the runner starts. */
    function waitingTour() {
        const waits: { next: string; signal: AbortSignal; done: (ok: boolean) => void }[] = []
        const tour = createTour({
            steps: () => [{ ...step('a'), waitsForClick: 'a' }, step('b')],
            reveal: () => Promise.resolve(document.createElement('div')),
            waitFor: (next, signal) =>
                new Promise((done) => waits.push({ next: next.target, signal, done })),
        })
        return { tour, waits }
    }

    it("waits for the next stop's element, then moves on", async () => {
        const { tour, waits } = waitingTour()
        await tour.start()
        expect(waits.map((w) => w.next)).toEqual(['b'])
        waits[0].done(true)
        await vi.waitFor(() => expect(shown(tour)).toBe('b'))
    })

    it('stops waiting when the tour ends', async () => {
        const { tour, waits } = waitingTour()
        await tour.start()
        tour.end()
        expect(waits[0].signal.aborted).toBe(true)
        waits[0].done(true)
        await Promise.resolve()
        expect(tour.active.value).toBe(false)
    })

    it('drops a wait that a move overtook', async () => {
        const { tour, waits } = waitingTour()
        await tour.start()
        await tour.next()
        await tour.back()
        expect(waits[0].signal.aborted).toBe(true)
        // The old wait settling late must not move the tour off the stop shown again.
        waits[0].done(true)
        await Promise.resolve()
        expect(shown(tour)).toBe('a')
    })
})
