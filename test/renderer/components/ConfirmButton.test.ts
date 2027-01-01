// A list has a ConfirmButton or SkillChip per row, so their popovers hold nothing until opened,
// and what opens must be there in time to take focus.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import ConfirmButton from '../../../src/components/ui/ConfirmButton.vue'
import SkillChip from '../../../src/components/ui/SkillChip.vue'
import { openPopover } from '../helpers/popover'

let wrapper: VueWrapper

afterEach(() => wrapper.unmount())

const toggle = (newState: string) => Object.assign(new Event('toggle'), { newState })

describe('ConfirmButton', () => {
    function mountConfirm(props: Record<string, unknown> = {}) {
        wrapper = mount(ConfirmButton, {
            props: { label: 'Delete', prompt: 'Delete this job?', ...props },
            attachTo: document.body,
        })
        return wrapper.get('[role="alertdialog"]')
    }

    it('holds nothing while closed, and stays the target of its button', () => {
        const popover = mountConfirm()
        expect(popover.element.childElementCount).toBe(0)
        expect(wrapper.get('button').attributes('popovertarget')).toBe(popover.attributes('id'))
    })

    // covers A11Y-12
    it('shows the question with focus on Cancel once open', async () => {
        const popover = mountConfirm()
        await openPopover(popover.element)
        expect(popover.text()).toContain('Delete this job?')
        expect(document.activeElement?.textContent?.trim()).toBe('Cancel')
    })

    // A browser sends `toggle` a task after `beforetoggle`; this holds even with no gap at all.
    it('focuses Cancel when toggle comes straight after beforetoggle', async () => {
        const popover = mountConfirm()
        popover.element.removeAttribute('popover')
        popover.element.dispatchEvent(
            Object.assign(new Event('beforetoggle'), { newState: 'open' }),
        )
        popover.element.dispatchEvent(toggle('open'))
        await nextTick()
        expect(document.activeElement?.textContent?.trim()).toBe('Cancel')
    })

    it('skips a busy Cancel for the first button that can take focus', async () => {
        const popover = mountConfirm({ busy: true, confirmLabel: 'Yes, delete' })
        await openPopover(popover.element)
        expect(popover.get('button').attributes('disabled')).toBeDefined()
        expect(document.activeElement?.textContent?.trim()).toBe('Yes, delete')
    })

    it('confirms from the open question, and empties again when closed', async () => {
        const popover = mountConfirm()
        await openPopover(popover.element)
        await popover.findAll('button')[1].trigger('click')
        expect(wrapper.emitted('confirm')).toHaveLength(1)

        popover.element.dispatchEvent(toggle('closed'))
        await nextTick()
        expect(popover.element.childElementCount).toBe(0)
    })
})

describe('SkillChip', () => {
    function mountChip(years: number | null) {
        wrapper = mount(SkillChip, {
            props: { name: 'Go', years, yearsLabel: 'Years of experience' },
            attachTo: document.body,
        })
        return wrapper.get('[popover]')
    }

    it('holds no field while closed', () => {
        expect(mountChip(3).element.childElementCount).toBe(0)
    })

    it("opens on the skill's years with focus in the field, each time", async () => {
        const popover = mountChip(3)
        await openPopover(popover.element)
        const input = () => popover.get<HTMLInputElement>('input').element
        expect(input().value).toBe('3')
        expect(document.activeElement).toBe(input())

        await popover.get('input').setValue('40')
        popover.element.dispatchEvent(toggle('closed'))
        await nextTick()
        await openPopover(popover.element)
        expect(input().value).toBe('3')
    })

    it('saves the years typed', async () => {
        const popover = mountChip(null)
        await openPopover(popover.element)
        await popover.get('input').setValue('5')
        await popover.get('input').trigger('keydown', { key: 'Enter' })
        expect(wrapper.emitted('update:years')).toEqual([[5]])
    })
})
