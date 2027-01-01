// The Add company modal's website: the site's name prefills a blank Name, a typed one is
// kept, and a slow or failed read never blocks Create. Main is faked through window.api.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import NewCompanyModal from '../../../src/components/company/NewCompanyModal.vue'
import { useCompanyStore } from '../../../src/store/companies'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildCompany } from '../helpers/models'
import { pasteInto } from '../helpers/paste'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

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

const ACME = buildCompany({ id: 'acme', name: 'Acme Corp', url: 'https://www.acme.com' })

let api: FakeApi
let wrapper: VueWrapper
let reads: ((name: string | null) => void)[]

beforeEach(async () => {
    api = fakeApi()
    reads = []
    api.readCompanySiteName.mockImplementation(() => new Promise((resolve) => reads.push(resolve)))
    api.cancelReadCompanySiteName.mockResolvedValue(undefined)
    api.createCompany.mockResolvedValue('new-company')
    api.getCompany.mockResolvedValue(buildCompany({ id: 'new-company', name: 'Hooli' }))
    api.resolveCompanyLogo.mockResolvedValue(ACME)
    useCompanyStore().companies = [ACME]

    wrapper = mount(NewCompanyModal, {
        props: { modelValue: false },
    })
    await wrapper.setProps({ modelValue: true })
})

afterEach(() => wrapper.unmount())

const nameValue = () => (wrapper.find('#new-company-name').element as HTMLInputElement).value
const submitButton = () => wrapper.find('button[type="submit"]')

async function enterUrl(url: string) {
    const input = wrapper.find('#new-company-url')
    await input.setValue(url)
    await input.trigger('focusout')
    await flushPromises()
}

async function finishRead(name: string | null) {
    reads.at(-1)!(name)
    await flushPromises()
}

async function create() {
    await wrapper.find('form').trigger('submit')
    await flushPromises()
}

describe('website', () => {
    it("fills a blank name with the site's name", async () => {
        await enterUrl('hooli.com')
        expect(api.readCompanySiteName).toHaveBeenCalledWith(expect.any(String), 'hooli.com')
        expect(wrapper.find('[role="progressbar"]').exists()).toBe(true)
        await finishRead('Hooli XYZ')
        expect(nameValue()).toBe('Hooli XYZ')
        expect(wrapper.find('[role="progressbar"]').exists()).toBe(false)
    })

    it('reads a pasted website without waiting for the field to lose focus', async () => {
        await pasteInto(wrapper.find('#new-company-url'), 'hooli.com')
        await flushPromises()
        expect(api.readCompanySiteName).toHaveBeenCalledWith(expect.any(String), 'hooli.com')
    })

    it('waits for focus to leave before reading a typed website', async () => {
        await wrapper.find('#new-company-url').setValue('hooli.com')
        await flushPromises()
        expect(api.readCompanySiteName).not.toHaveBeenCalled()
    })

    it('falls back to the host when the site has no name', async () => {
        await enterUrl('hooli.com')
        await finishRead(null)
        expect(nameValue()).toBe('Hooli')
    })

    it('keeps a typed name', async () => {
        await wrapper.find('#new-company-name').setValue('Hooli Inc')
        await enterUrl('hooli.com')
        expect(api.readCompanySiteName).not.toHaveBeenCalled()
        expect(nameValue()).toBe('Hooli Inc')
    })

    it('keeps a name typed while the read runs', async () => {
        await enterUrl('hooli.com')
        await wrapper.find('#new-company-name').setValue('Hooli Inc')
        await finishRead('Hooli XYZ')
        expect(nameValue()).toBe('Hooli Inc')
    })

    it('creates from the host while the read is still running', async () => {
        await enterUrl('hooli.com')
        expect(submitButton().attributes('disabled')).toBeUndefined()
        await create()
        expect(api.createCompany).toHaveBeenCalledWith(
            expect.objectContaining({ name: 'Hooli', url: 'hooli.com' }),
            undefined,
        )
        expect(api.cancelReadCompanySiteName).toHaveBeenCalled()
        expect(wrapper.emitted('chosen')).toEqual([['new-company']])
    })

    it('offers the existing company for the same host', async () => {
        await enterUrl('acme.com')
        await finishRead('Acme Rockets')
        expect(submitButton().text()).toBe('Open Acme Corp')
        await create()
        expect(api.createCompany).not.toHaveBeenCalled()
        expect(wrapper.emitted('chosen')).toEqual([['acme']])
    })

    it('cancels the read when closed', async () => {
        await enterUrl('hooli.com')
        await wrapper.setProps({ modelValue: false })
        expect(api.cancelReadCompanySiteName).toHaveBeenCalled()
    })

    it('needs a name or a website', () => {
        expect(submitButton().attributes('disabled')).toBeDefined()
    })
})
