// The header over a Style tab (sc-318): "Copy style from…", locked until the
// edits are saved, the Form / File toggle (sc-319) and the resume guide (sc-299).
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import StyleHeader from '../../../src/components/resume/StyleHeader.vue'

const REPLACE = 'Copy style from…'

let wrapper: VueWrapper

function mountHeader(
    props: {
        dirty?: boolean
        busy?: boolean
        resettable?: boolean
        canReset?: boolean
    } = {},
) {
    wrapper = mount(StyleHeader, {
        props: { dirty: false, mode: 'file', ...props },
    })
}

afterEach(() => wrapper.unmount())

const button = (text: string) => wrapper.findAll('button').find((b) => b.text() === text)

describe('"Copy style from…"', () => {
    it("shows, with no Convert menu and no file name, as users don't need it", () => {
        mountHeader()
        expect(button(REPLACE)).toBeDefined()
        expect(wrapper.find('button[aria-label="More style actions"]').exists()).toBe(false)
        expect(wrapper.text()).not.toContain('.typ')
    })

    it('emits replace when clean', async () => {
        mountHeader()
        await button(REPLACE)!.trigger('click')
        expect(wrapper.emitted('replace')).toHaveLength(1)
    })

    it('is disabled with "Save your edits first" while dirty', () => {
        mountHeader({ dirty: true })
        expect(button(REPLACE)!.attributes('disabled')).toBeDefined()
        expect(button(REPLACE)!.attributes('title')).toBe('Save your edits first')
    })

    it('is disabled while busy', () => {
        mountHeader({ busy: true })
        expect(button(REPLACE)!.attributes('disabled')).toBeDefined()
    })
})

describe('"Reset to style defaults" (sc-416)', () => {
    const RESET = 'Reset to style defaults'

    it('shows only for a form that covers settings', () => {
        mountHeader()
        expect(button(RESET)).toBeUndefined()
        wrapper.unmount()
        mountHeader({ resettable: true, canReset: true })
        expect(button(RESET)).toBeDefined()
    })

    it('emits reset', async () => {
        mountHeader({ resettable: true, canReset: true })
        await button(RESET)!.trigger('click')
        expect(wrapper.emitted('reset')).toHaveLength(1)
    })

    it('is disabled with nothing to reset', () => {
        mountHeader({ resettable: true, canReset: false })
        expect(button(RESET)!.attributes('disabled')).toBeDefined()
    })
})

describe('the header', () => {
    it('switches between Form and File', async () => {
        mountHeader()
        await button('Form')!.trigger('click')
        expect(wrapper.emitted('update:mode')).toEqual([['form']])
    })

    it('opens the resume guide, even while dirty (sc-299)', async () => {
        mountHeader({ dirty: true })
        const guide = wrapper.find('button[aria-label="Resume guide"]')
        expect(guide.attributes('disabled')).toBeUndefined()
        await guide.trigger('click')
        expect(wrapper.emitted('guide')).toHaveLength(1)
    })
})
