// The bar over a file's proposed edits (sc-291): what it says and what its buttons ask for.
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ProposalBar from '../../../src/components/resume/ProposalBar.vue'

function mountBar(props: Partial<InstanceType<typeof ProposalBar>['$props']> = {}) {
    return mount(ProposalBar, {
        props: {
            stale: false,
            editing: false,
            busy: false,
            sideBySide: false,
            ...props,
        },
    })
}

const button = (wrapper: ReturnType<typeof mountBar>, label: string) =>
    wrapper.findAll('button').find((b) => b.text() === label)!

describe('ProposalBar', () => {
    it('says the edits wait for review, with Accept all and Reject all', async () => {
        const wrapper = mountBar()
        expect(wrapper.text()).toContain('Proposed Edits')
        await button(wrapper, 'Accept all').trigger('click')
        await button(wrapper, 'Reject all').trigger('click')
        expect(Object.keys(wrapper.emitted())).toEqual(
            expect.arrayContaining(['acceptAll', 'rejectAll']),
        )
    })

    it('says when some edits are stale', () => {
        expect(mountBar({ stale: true }).text()).toContain(
            'Some edits are on text you changed since, so they can only be rejected.',
        )
    })

    it('waits while the AI is still editing', () => {
        const wrapper = mountBar({ busy: true })
        expect(wrapper.text()).toContain('The AI is still editing.')
        expect(button(wrapper, 'Accept all').attributes('disabled')).toBeDefined()
        expect(button(wrapper, 'Reject all').attributes('disabled')).toBeDefined()
    })

    it('switches between the editor and the edits, with the layout toggle only on the edits', async () => {
        const wrapper = mountBar()
        await button(wrapper, 'Edit the document').trigger('click')
        expect(wrapper.emitted('update:editing')).toEqual([[true]])
        expect(wrapper.find('[role="switch"]').exists()).toBe(true)
        await wrapper.setProps({ editing: true })
        expect(button(wrapper, 'Review the edits')).toBeDefined()
        expect(wrapper.find('[role="switch"]').exists()).toBe(false)
    })

    it('names the style over the Style tab', () => {
        expect(button(mountBar({ forStyle: true }), 'Edit the style')).toBeDefined()
    })

    it('flips side by side from its switch', async () => {
        const wrapper = mountBar()
        await wrapper.get('[role="switch"]').trigger('click')
        expect(wrapper.emitted('update:sideBySide')).toEqual([[true]])
    })
})
