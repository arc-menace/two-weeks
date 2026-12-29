// Settings → Data's backup and restore (sc-141).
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

beforeEach(() => {
    api = fakeApi()
    useDeviceSettingsStore().settings = buildDeviceSettings()
    wrapper = mount(DataSettings, {
        global: { stubs: { ImportApplicationsModal: true, DataExportDialog: true } },
    })
})

afterEach(() => wrapper.unmount())

async function click(label: string) {
    const button = wrapper.findAll('button').find((b) => b.text() === label)
    if (!button) throw new Error(`no "${label}" button`)
    await button.trigger('click')
    await flushPromises()
}

// covers SET-105
describe('Back up now…', () => {
    it('says so once saved', async () => {
        api.saveBackup.mockResolvedValue(true)
        await click('Back up now…')
        expect(wrapper.find('[role="status"]').text()).toBe('Backup saved.')
    })

    it('says nothing when cancelled', async () => {
        api.saveBackup.mockResolvedValue(false)
        await click('Back up now…')
        expect(wrapper.find('[role="status"]').exists()).toBe(false)
    })

    it('shows a failure', async () => {
        api.saveBackup.mockRejectedValue(new Error('No space'))
        await click('Back up now…')
        expect(wrapper.find('[role="alert"]').text()).toContain('No space')
    })
})

// covers SET-114
describe('Open log folder', () => {
    it('opens it', async () => {
        api.openLogFolder.mockResolvedValue(undefined)
        await click('Open log folder')
        expect(api.openLogFolder).toHaveBeenCalledOnce()
        expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    })

    it('shows a failure', async () => {
        api.openLogFolder.mockRejectedValue(new Error("Couldn't open the log folder."))
        await click('Open log folder')
        expect(wrapper.find('[role="alert"]').text()).toBe("Couldn't open the log folder.")
    })
})

// covers SET-106
describe('Restore from file…', () => {
    const opened = { token: 'token', createdAt: new Date(2026, 2, 4, 15, 5), databaseOnly: false }

    it('asks first, naming when the backup was made, and restores on yes', async () => {
        api.openBackup.mockResolvedValue(opened)
        await click('Restore from file…')
        expect(wrapper.find('dialog').text()).toContain('March 4, 2026')
        expect(api.restoreBackup).not.toHaveBeenCalled()
        await click('Restore and restart')
        expect(api.restoreBackup).toHaveBeenCalledExactlyOnceWith('token')
    })

    it('restores nothing on Cancel, or when no file is picked', async () => {
        api.openBackup.mockResolvedValueOnce(opened).mockResolvedValueOnce(null)
        await click('Restore from file…')
        await click('Cancel')
        expect(api.discardBackup).toHaveBeenCalledOnce()
        await click('Restore from file…')
        expect(wrapper.find('dialog').attributes('open')).toBeUndefined()
        expect(api.restoreBackup).not.toHaveBeenCalled()
    })

    it('warns that a copy of the database alone has no images or files', async () => {
        api.openBackup.mockResolvedValue({ ...opened, databaseOnly: true })
        await click('Restore from file…')
        expect(wrapper.find('dialog').text()).toContain('This copy has no images')
    })

    it('shows why a file was refused', async () => {
        api.openBackup.mockRejectedValue(new Error('Not a backup'))
        await click('Restore from file…')
        expect(wrapper.find('[role="alert"]').text()).toContain('Not a backup')
    })
})
