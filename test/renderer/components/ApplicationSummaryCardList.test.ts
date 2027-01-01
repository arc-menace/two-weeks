// The applications list against the shared clock: a tick redraws only what it changed, since
// every card reads the time and a list can hold hundreds. Then which cards animate when the
// list shuts to its rail or changes card size, and the one margin that stands in for the rest.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, type ComponentPublicInstance } from 'vue'
import ApplicationSummaryCardList from '../../../src/components/application/ApplicationSummaryCardList.vue'
import { fakeApi } from '../helpers/api'
import { application, interviewOn, oct, seedSearch, sentOn, useHomeClock } from '../helpers/home'
import { buildApplicationProCon } from '../helpers/models'
import { useApplicationStore } from '../../../src/store/applications'
import { useTabStore } from '../../../src/store/tabs'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()
useHomeClock()

let wrapper: VueWrapper
/** The components redrawn since the list mounted, by name. */
let redrawn: string[]

beforeEach(() => {
    fakeApi()
    HTMLElement.prototype.scrollIntoView = vi.fn()
    redrawn = []
})

afterEach(() => wrapper.unmount())

function list() {
    wrapper = mount(ApplicationSummaryCardList, {
        global: {
            mixins: [
                {
                    updated(this: ComponentPublicInstance) {
                        redrawn.push(this.$options.__name ?? '')
                    },
                },
            ],
        },
    })
}

async function minutesPass(minutes: number) {
    vi.advanceTimersByTime(minutes * 60_000)
    await nextTick()
}

const upcoming = () => wrapper.findAll('.tw-marker--upcoming').length

describe('the applications list on a tick of the clock', () => {
    it('redraws nothing when no card reads differently', async () => {
        seedSearch({}, [
            { ...application([{ eventDate: oct(2) }]), prosCons: [buildApplicationProCon()] },
            sentOn(3, interviewOn(20, 10)),
        ])
        list()
        expect(wrapper.text()).toContain('1 pro')

        await minutesPass(5)
        expect(redrawn).toEqual([])
    })

    it('redraws only the timeline whose step came due, and its marker', async () => {
        // Now is 3pm on the 14th: the interview at 4 is still ahead.
        seedSearch({}, [sentOn(3, interviewOn(14, 16)), sentOn(5)])
        list()
        expect(upcoming()).toBe(1)

        await minutesPass(61)
        expect(upcoming()).toBe(0)
        expect(redrawn).toEqual(['TimelineMarker', 'ApplicationTimelineSummary'])
    })
})

describe('which cards animate', () => {
    /** Tall enough for ten logos: a shut reaches 11 cards either side of the selected one, a resize 8. */
    const WINDOW = 560
    const LARGE = 200
    const COMPACT = 90
    const LOGO = 56

    type Call = { el: HTMLElement; frames: Record<string, string>[]; timing: { fill?: string } }
    let calls: (Call & { cancel: ReturnType<typeof vi.fn> })[]

    beforeEach(() => {
        calls = []
        HTMLElement.prototype.animate = function (this: HTMLElement, frames, timing) {
            const cancel = vi.fn()
            calls.push({
                el: this,
                frames: frames as Call['frames'],
                timing: timing as object,
                cancel,
            })
            return { cancel, onfinish: null } as unknown as Animation
        }
        vi.stubGlobal('matchMedia', () => ({ matches: false }))
        vi.stubGlobal('innerHeight', WINDOW)
        // jsdom lays nothing out: a card is as tall as its size, told apart by the large one's star.
        vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
            this: HTMLElement,
        ) {
            return this.querySelector('[aria-label="Add to favorites"]') ? LARGE : COMPACT
        })
    })
    afterEach(() => {
        delete (HTMLElement.prototype as Partial<HTMLElement>).animate
        vi.restoreAllMocks()
        vi.unstubAllGlobals()
    })

    const rows = () => wrapper.findAll('[data-focus-row]')
    const indexes = (selector: string) =>
        rows().flatMap((row, i) => (row.find(selector).exists() ? [i] : []))
    const range = (from: number, to: number) =>
        Array.from({ length: to - from + 1 }, (_, i) => from + i)
    const margins = () => calls.filter((c) => 'marginTop' in c.frames[0])
    const marginEnds = () => margins().map((c) => c.frames.map((f) => f.marginTop))
    /** The rows whose card got a height animation. */
    const resized = () =>
        calls
            .filter((c) => 'height' in c.frames[0])
            .map((c) => rows().findIndex((row) => row.element.firstElementChild === c.el))
    const settle = async () => {
        await nextTick()
        await nextTick()
        await nextTick()
    }

    /** A list of `count` large cards with the one at `selected` open in a tab. */
    async function listOf(count: number, selected: number | null) {
        seedSearch(
            {},
            range(1, count).map((n) =>
                application([{ eventDate: oct(2) }], `Job ${String(n).padStart(2, '0')}`),
            ),
        )
        wrapper = mount(ApplicationSummaryCardList, { props: { size: 'large' } })
        if (selected === null) return
        useTabStore().openApplicationTracker(rows()[selected].attributes('data-focus-row')!, true)
        await nextTick()
    }

    async function shut() {
        await wrapper.setProps({ slide: 'shut' })
        await settle()
    }

    describe('as the list shuts to its rail', () => {
        it('shrinks the cards within a window of the selected one, and moves the rest by one margin', async () => {
            await listOf(60, 30)
            await shut()
            expect(indexes('.tw-shut')).toEqual(range(19, 41))
            // The others keep their text's width, so nothing rewraps under the moving edge.
            expect(indexes('.tw-sliding')).toEqual(range(0, 59))
            expect(margins().map((c) => c.el)).toEqual([rows()[0].element])
            expect(marginEnds()).toEqual([['0px', `${19 * (LOGO - LARGE)}px`]])
            expect(margins()[0].timing.fill).toBe('forwards')
        })

        it('needs no margin with the selected card near the top', async () => {
            await listOf(60, 2)
            await shut()
            expect(indexes('.tw-shut')).toEqual(range(0, 13))
            expect(calls).toEqual([])
        })

        it('makes up for every card above a selected one near the bottom', async () => {
            await listOf(60, 57)
            await shut()
            expect(indexes('.tw-shut')).toEqual(range(46, 59))
            expect(marginEnds()).toEqual([['0px', `${46 * (LOGO - LARGE)}px`]])
        })

        it('shrinks every card with none selected, since nothing holds the view', async () => {
            await listOf(60, null)
            await shut()
            expect(indexes('.tw-shut')).toEqual(range(0, 59))
            expect(calls).toEqual([])
        })

        it('shrinks every card when the filter hides the selected one', async () => {
            // A window of two logos, so a selected card among the nine left would have skipped some.
            vi.stubGlobal('innerHeight', 2 * LOGO)
            await listOf(60, 30)
            const selected = rows()[30].find('h3').text()
            useApplicationStore().applicationFilter.query = selected.startsWith('Job 0')
                ? 'Job 1'
                : 'Job 0'
            await nextTick()
            expect(rows().length).toBeGreaterThan(8)
            expect(wrapper.text()).not.toContain(selected)
            await shut()
            expect(indexes('.tw-shut')).toEqual(range(0, rows().length - 1))
            expect(calls).toEqual([])
        })

        it('skips none in a list the window holds', async () => {
            await listOf(12, 0)
            await shut()
            expect(indexes('.tw-shut')).toEqual(range(0, 11))
            expect(calls).toEqual([])
        })

        it('drops the margin and the skipping when the slide turns back', async () => {
            await listOf(60, 30)
            await shut()
            await wrapper.setProps({ slide: 'open' })
            await settle()
            expect(margins()[0].cancel).toHaveBeenCalledOnce()
            expect(wrapper.find('.tw-shut').exists()).toBe(false)

            // Shut again, it is worked out afresh rather than left over.
            await shut()
            expect(indexes('.tw-shut')).toEqual(range(19, 41))
            expect(margins()).toHaveLength(2)

            await wrapper.setProps({ slide: undefined })
            await settle()
            expect(margins()[1].cancel).toHaveBeenCalledOnce()
            expect(wrapper.find('.tw-sliding').exists()).toBe(false)
        })
    })

    describe('between the two sizes of card', () => {
        async function resize(size: 'large' | 'compact') {
            await wrapper.setProps({ size })
            await settle()
        }

        it('shrinks the cards near the selected one, and gives back what those above lost', async () => {
            await listOf(60, 30)
            await resize('compact')
            expect(resized()).toEqual(range(22, 38))
            expect(margins().map((c) => c.el)).toEqual([rows()[0].element])
            expect(marginEnds()).toEqual([[`${22 * (LARGE - COMPACT)}px`, '0px']])
        })

        it('grows them the same way, from a margin the other side of none', async () => {
            await listOf(60, 30)
            await resize('compact')
            calls.length = 0
            await resize('large')
            expect(resized()).toEqual(range(22, 38))
            expect(marginEnds()).toEqual([[`${22 * (COMPACT - LARGE)}px`, '0px']])
        })

        it('cancels a resize another one interrupts, its margin too', async () => {
            await listOf(60, 30)
            await resize('compact')
            const first = [...calls]
            await resize('large')
            expect(first.length).toBe(18)
            for (const call of first) expect(call.cancel).toHaveBeenCalledOnce()
        })

        it('resizes every card with none selected, or in a list the window holds', async () => {
            await listOf(60, null)
            await resize('compact')
            expect(resized()).toEqual(range(0, 59))
            expect(margins()).toEqual([])
            wrapper.unmount()

            calls.length = 0
            await listOf(9, 0)
            await resize('compact')
            expect(resized()).toEqual(range(0, 8))
            expect(margins()).toEqual([])
        })
    })
})
