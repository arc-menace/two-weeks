// The import dialog's opening: by its model once mounted, and on mount when the applications
// page builds it for the first Import click. And its closing: the file stays until it has faded out. The wizard's steps have their own suites.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import {
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
    type MockInstance,
} from 'vitest'
import ImportApplicationsModal from '../../../src/components/application/ImportApplicationsModal.vue'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { useJobSearchStore } from '../../../src/store/jobSearches'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildDeviceSettings, buildJobSearch } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

beforeAll(() => {
    // jsdom has no modal dialogs.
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

let api: FakeApi
let wrapper: VueWrapper
let showModal: MockInstance

beforeEach(() => {
    api = fakeApi()
    useDeviceSettingsStore().settings = buildDeviceSettings({ activeJobSearchId: 'search' })
    useJobSearchStore().jobSearches = [buildJobSearch({ id: 'search' })]
    showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal')
})

afterEach(() => {
    wrapper.unmount()
    showModal.mockRestore()
})

const isOpen = () => wrapper.find('dialog').attributes('open') !== undefined

describe('opening the import dialog', () => {
    it('opens once when mounted with its model already true', async () => {
        wrapper = mount(ImportApplicationsModal, { props: { modelValue: true } })
        await flushPromises()
        expect(showModal).toHaveBeenCalledOnce()
        expect(isOpen()).toBe(true)
    })

    it('stays shut when mounted closed, and opens once when its model turns true', async () => {
        wrapper = mount(ImportApplicationsModal, { props: { modelValue: false } })
        await flushPromises()
        expect(showModal).not.toHaveBeenCalled()

        await wrapper.setProps({ modelValue: true })
        expect(showModal).toHaveBeenCalledOnce()
        expect(isOpen()).toBe(true)
    })
})

// covers APP-26
describe('closing the import', () => {
    let finishFade: () => void

    beforeEach(async () => {
        api.openImportFile.mockResolvedValue({
            token: 'token-1',
            fileName: 'jobs.csv',
            sheets: [
                {
                    name: 'Sheet1',
                    width: 1,
                    topRows: [
                        { row: 1, cells: ['Title'] },
                        { row: 2, cells: ['Engineer'] },
                    ],
                    rowNumbers: [1, 2],
                },
            ],
        })
        api.discardImport.mockResolvedValue()
        wrapper = mount(ImportApplicationsModal, { props: { modelValue: false } })
        await wrapper.setProps({ modelValue: true })
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'Choose file…')!
            .trigger('click')
        await flushPromises()

        const dialog = wrapper.find('dialog').element as HTMLDialogElement
        const finished = new Promise<void>((resolve) => (finishFade = resolve))
        dialog.getAnimations = () => [{ finished } as unknown as Animation]
        // jsdom doesn't know :popover-open.
        vi.spyOn(dialog, 'matches').mockImplementation(() => dialog.open)
    })

    it('keeps the file until the fade is over, then drops it', async () => {
        await wrapper.setProps({ modelValue: false })
        await flushPromises()
        expect(wrapper.text()).toContain('jobs.csv')
        expect(api.discardImport).not.toHaveBeenCalled()

        finishFade()
        await flushPromises()
        expect(wrapper.text()).not.toContain('jobs.csv')
        expect(api.discardImport).toHaveBeenCalledExactlyOnceWith('token-1')
    })

    it('drops the file when opened again mid-fade', async () => {
        await wrapper.setProps({ modelValue: false })
        await wrapper.setProps({ modelValue: true })
        expect(wrapper.text()).not.toContain('jobs.csv')

        finishFade()
        await flushPromises()
        expect(api.discardImport).toHaveBeenCalledExactlyOnceWith('token-1')
    })
})
