// Settings → Data's export (sc-67), opened from its row.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import DataSettings from '../../../src/components/settings/DataSettings.vue'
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

beforeEach(async () => {
    api = fakeApi()
    useDeviceSettingsStore().settings = buildDeviceSettings()
    wrapper = mount(DataSettings, { global: { stubs: { ImportApplicationsModal: true } } })
    await wrapper
        .findAll('button')
        .find((b) => b.text() === 'Export…')!
        .trigger('click')
})

afterEach(() => wrapper.unmount())

const dialog = () => wrapper.find('dialog[aria-labelledby="data-export-title"]')
const isOpen = () => dialog().attributes('open') !== undefined
const checkbox = (label: string) =>
    dialog()
        .findAll('label')
        .find((l) => l.text() === label)!
        .find('input')
const submit = async () => {
    await dialog().find('form').trigger('submit')
    await flushPromises()
}

// covers SET-115, SET-116
describe('Export…', () => {
    it('starts on everything, as Excel', async () => {
        api.saveDataExport.mockResolvedValue(null)
        await submit()
        expect(api.saveDataExport).toHaveBeenCalledExactlyOnceWith({
            tables: ['applications', 'companies', 'contacts'],
            format: 'xlsx',
            jobSearchId: null,
            longText: true,
        })
        // Cancelled in the save dialog
        expect(isOpen()).toBe(true)
    })

    it('sends the choices and says what was saved', async () => {
        api.saveDataExport.mockResolvedValue({ applications: 12, contacts: 1 })
        await checkbox('Companies').setValue(false)
        await checkbox('Include descriptions and notes').setValue(false)
        await dialog()
            .findAll('[role="radio"]')
            .find((b) => b.text() === 'CSV')!
            .trigger('click')
        await submit()
        expect(api.saveDataExport).toHaveBeenCalledExactlyOnceWith({
            tables: ['applications', 'contacts'],
            format: 'csv',
            jobSearchId: null,
            longText: false,
        })
        expect(isOpen()).toBe(false)
        expect(wrapper.find('[role="status"]').text()).toBe(
            'Exported 12 applications and 1 contact.',
        )
    })

    it('needs something to export', async () => {
        for (const label of ['Applications', 'Companies', 'Contacts'])
            await checkbox(label).setValue(false)
        expect(dialog().find('[role="alert"]').text()).toBe('Choose at least one thing to export.')
        expect(dialog().find('[type="submit"]').attributes('disabled')).toBeDefined()
    })

    it('keeps the dialog open with a failure', async () => {
        api.saveDataExport.mockRejectedValue(new Error('No space'))
        await submit()
        expect(isOpen()).toBe(true)
        expect(dialog().find('[role="alert"]').text()).toContain('No space')
    })
})
