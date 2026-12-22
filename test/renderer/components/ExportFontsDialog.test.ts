// The question before a template export that would pack licensed fonts (sc-417).
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import ExportFontsDialog from '../../../src/components/resume/ExportFontsDialog.vue'

beforeAll(() => {
    Object.assign(HTMLDialogElement.prototype, {
        showModal(this: HTMLDialogElement) {
            this.setAttribute('open', '')
        },
        close(this: HTMLDialogElement) {
            this.removeAttribute('open')
            this.dispatchEvent(new Event('close'))
        },
    })
})

type Answer = { include: boolean } | null
let wrapper: VueWrapper

beforeEach(() => {
    wrapper = mount(ExportFontsDialog, {
        attachTo: document.body,
    })
})
afterEach(() => wrapper.unmount())

const ask = (fonts: string[], remembered: boolean) =>
    (wrapper.vm as unknown as { ask: (f: string[], r: boolean) => Promise<Answer> }).ask(
        fonts,
        remembered,
    )
const button = (text: string) => wrapper.findAll('button').find((b) => b.text() === text)!
const checkbox = () => wrapper.find<HTMLInputElement>('input[type="checkbox"]')
const WARNING = 'Sharing licensed fonts may break their license agreement.'

describe('ExportFontsDialog', () => {
    it('names the fonts it leaves out, with the box off and no warning', async () => {
        void ask(['Arial', 'Calibri'], false)
        await wrapper.vm.$nextTick()
        expect(wrapper.text()).toContain(
            "Arial, Calibri may only be licensed for this computer, so they're left out.",
        )
        expect(wrapper.text()).toContain('Include licensed fonts')
        expect(checkbox().element.checked).toBe(false)
        expect(wrapper.text()).not.toContain(WARNING)
    })

    it('starts from the remembered choice, with the warning', async () => {
        void ask(['Calibri'], true)
        await wrapper.vm.$nextTick()
        expect(checkbox().element.checked).toBe(true)
        expect(wrapper.find('[role="alert"]').text()).toBe(WARNING)
    })

    it('answers with the box as left on Export', async () => {
        const answer = ask(['Calibri'], false)
        await checkbox().setValue(true)
        await wrapper.find('form').trigger('submit')
        expect(await answer).toEqual({ include: true })
    })

    it('answers null on Cancel', async () => {
        const answer = ask(['Calibri'], false)
        await button('Cancel').trigger('click')
        expect(await answer).toBeNull()
    })
})
