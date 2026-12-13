// Steps through a tour. Kept free of the router, stores and DOM so its rules
// (skipping a missing stop, a stale step losing to a newer one) test on their own.
import { computed, ref, shallowRef } from 'vue'
import type { TourStep } from './steps'

export interface TourDeps {
    /** The steps that apply right now, read on each start. */
    steps: () => TourStep[]
    /** Takes the app to the step's page and resolves with its element, or null when it never shows up. */
    reveal: (step: TourStep) => Promise<HTMLElement | null>
    /** Runs before the steps are read, on each start. */
    begin?: () => void | Promise<void>
    /** Runs once when a started tour ends, however it ends. */
    finish?: () => void
    /**
     * For a stop that waits for the user's click: resolves true once `next`'s element shows up,
     * false if `signal` aborts first.
     */
    waitFor?: (next: TourStep, signal: AbortSignal) => Promise<boolean>
}

type Moved = 'shown' | 'none' | 'stale'

export function createTour(deps: TourDeps) {
    const steps = shallowRef<TourStep[]>([])
    const index = ref(-1)
    const target = shallowRef<HTMLElement | null>(null)
    const moving = ref(false)
    // Bumped by every move, so a slow reveal that a later Next or End overtook is dropped.
    let generation = 0
    let began = false
    /** Stops the wait of the stop showing, when it waits for a click. */
    let waiting: AbortController | null = null

    function stopWaiting() {
        waiting?.abort()
        waiting = null
    }

    /** A stop that waits for a click moves on by itself once the click brings up the next stop. */
    function waitForClick(i: number) {
        const following = steps.value[i + 1]
        if (!steps.value[i].waitsForClick || !following || !deps.waitFor) return
        const mine = (waiting = new AbortController())
        void deps.waitFor(following, mine.signal).then((done) => {
            if (done && waiting === mine) void next()
        })
    }

    /** Shows the first step from `from` in direction `dir` whose element turns up. */
    async function go(from: number, dir: 1 | -1): Promise<Moved> {
        const mine = ++generation
        stopWaiting()
        moving.value = true
        try {
            for (let i = from; i >= 0 && i < steps.value.length; i += dir) {
                const el = await deps.reveal(steps.value[i])
                if (mine !== generation) return 'stale'
                if (el) {
                    index.value = i
                    target.value = el
                    waitForClick(i)
                    return 'shown'
                }
            }
            return 'none'
        } finally {
            if (mine === generation) moving.value = false
        }
    }

    function end() {
        generation++
        stopWaiting()
        moving.value = false
        steps.value = []
        index.value = -1
        target.value = null
        if (began) {
            began = false
            deps.finish?.()
        }
    }

    async function start() {
        end()
        const mine = ++generation
        began = true
        moving.value = true
        // Awaited only when it is async, so a tour with no begin shows its first stop in the same tick.
        const begun = deps.begin?.()
        if (begun) await begun
        // An End while it began wins; that End already finished.
        if (mine !== generation) return
        steps.value = deps.steps()
        if ((await go(0, 1)) === 'none') end()
    }

    async function next() {
        if (index.value < 0) return
        // Past the last stop (or every later one missing) is the end of the tour.
        if ((await go(index.value + 1, 1)) === 'none') end()
    }

    async function back() {
        if (index.value <= 0) return
        const current = index.value
        // Nothing earlier showed up: return to where the user was.
        if ((await go(current - 1, -1)) === 'none') await go(current, 1)
    }

    return {
        active: computed(() => index.value >= 0),
        step: computed(() => steps.value[index.value] ?? null),
        index,
        count: computed(() => steps.value.length),
        isLast: computed(() => index.value === steps.value.length - 1),
        target,
        moving,
        start,
        next,
        back,
        end,
    }
}

export type Tour = ReturnType<typeof createTour>
