// Removing a metric keeps the other rows their own inputs and puts focus on a neighbour,
// rather than dropping it to the page (sc-720).
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ref } from 'vue'
import KeyMetricsEditor from '../../../src/components/journal/KeyMetricsEditor.vue'
import type { KeyMetric } from '../../../src/models'

describe('focus after removing a metric (JRN-EN-5)', () => {
    let wrapper: VueWrapper

    beforeEach(() => {
        const model = ref<KeyMetric[]>([
            { value: '40%', label: 'faster builds' },
            { value: '3', label: 'teams' },
            { value: '$1M', label: 'saved' },
        ])
        wrapper = mount(KeyMetricsEditor, {
            props: {
                modelValue: model.value,
                'onUpdate:modelValue': (v: KeyMetric[]) => (model.value = v),
            },
            attachTo: document.body,
        })
    })

    afterEach(() => {
        wrapper.unmount()
    })

    const byLabel = (label: string) => wrapper.find<HTMLInputElement>(`[aria-label="${label}"]`)
    const focused = () => document.activeElement?.getAttribute('aria-label')

    async function remove(n: number) {
        const target = byLabel(`Remove metric ${n}`)
        target.element.focus()
        await target.trigger('click')
        await flushPromises()
    }

    it('goes to the metric that took its place, keeping each row its own text', async () => {
        const typed = byLabel('Metric 2 label').element

        await remove(1)

        expect(byLabel('Metric 1 label').element).toBe(typed)
        expect(byLabel('Metric 1 value').element.value).toBe('3')
        expect(byLabel('Metric 2 label').element.value).toBe('saved')
        expect(focused()).toBe('Remove metric 1')
    })

    it('goes to the metric before when the last is removed, and to "Add metric" when none is left', async () => {
        await remove(3)
        expect(focused()).toBe('Remove metric 2')

        await remove(2)
        await remove(1)
        expect(document.activeElement?.textContent?.trim()).toBe('Add metric')
    })
})
