// The import modal keeps its file, on screen and in main, until it has faded out.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import ImportApplicationsModal from '../../../src/components/application/ImportApplicationsModal.vue'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildDeviceSettings } from '../helpers/models'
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

let api: FakeApi
let wrapper: VueWrapper
let finishFade: () => void

beforeEach(async () => {
    api = fakeApi()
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
    useDeviceSettingsStore().settings = buildDeviceSettings()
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

afterEach(() => wrapper.unmount())

// covers APP-26
describe('closing the import', () => {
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
