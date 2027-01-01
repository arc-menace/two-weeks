// The applications list against the shared clock: a tick redraws only what it changed, since
// every card reads the time and a list can hold hundreds.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, type ComponentPublicInstance } from 'vue'
import ApplicationSummaryCardList from '../../../src/components/application/ApplicationSummaryCardList.vue'
import { fakeApi } from '../helpers/api'
import { application, interviewOn, oct, seedSearch, sentOn, useHomeClock } from '../helpers/home'
import { buildApplicationProCon } from '../helpers/models'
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
