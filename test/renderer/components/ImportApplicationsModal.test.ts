// The import dialog's opening: by its model once mounted, and on mount when the applications
// page builds it for the first Import click. The wizard's steps have their own suites.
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
import { fakeApi } from '../helpers/api'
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

let wrapper: VueWrapper
let showModal: MockInstance

beforeEach(() => {
    fakeApi()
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
