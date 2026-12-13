// Home's goal band: the period's name, how far along it is, and pips or a bar.
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import GoalBand from '../../../src/components/home/GoalBand.vue'
import type { GoalPeriod } from '../../../src/models'

function band(count: number, goal: number, period: GoalPeriod = 'week') {
    return mount(GoalBand, { props: { count, goal, period } })
}

const text = (wrapper: ReturnType<typeof band>) => wrapper.text().replace(/\s+/g, ' ')

describe('GoalBand', () => {
    // covers HOME-8
    it.each([
        ['day', 'Today'],
        ['week', 'This week'],
        ['month', 'This month'],
    ] as const)('names a %s goal "%s"', (period, label) => {
        expect(band(1, 10, period).find('h2').text()).toContain(label)
    })

    // covers HOME-8
    it('reads how many are left and count/goal', () => {
        const wrapper = band(6, 10)
        expect(text(wrapper)).toContain('· 4 to go')
        expect(text(wrapper)).toContain('6/10')
    })

    // covers HOME-8
    it.each([10, 13])('reads "Goal met!" with %i of 10 sent', (count) => {
        const wrapper = band(count, 10)
        expect(text(wrapper)).toContain('· Goal met!')
        expect(text(wrapper)).not.toContain('to go')
    })

    // covers HOME-8
    it('shows one pip per application up to a goal of 20, filled for each sent', () => {
        const meter = band(6, 20).find('[role="img"]')
        expect(meter.attributes('aria-label')).toBe('6 of 20 applications this week')
        expect(meter.findAll(':scope > span')).toHaveLength(20)
        expect(meter.findAll(':scope > span.bg-brand-500')).toHaveLength(6)
    })

    // covers HOME-8
    it('shows one bar for a goal over 20, filled to the share sent', () => {
        const meter = band(7, 28, 'month').find('[role="img"]')
        expect(meter.findAll(':scope > span')).toHaveLength(1)
        expect(meter.find('span > span').attributes('style')).toContain('width: 25%')
    })
})
