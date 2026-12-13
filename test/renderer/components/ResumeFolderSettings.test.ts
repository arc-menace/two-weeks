// Settings → Resume folders (sc-372): the list with its primary, adding, swapping
// and removing folders, and the question a parent or large folder asks first.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import ResumeFolderSettings from '../../../src/components/settings/ResumeFolderSettings.vue'
import type { ResumeFolderInfo } from '../../../src/shared/resumeFolders'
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

const PRIMARY: ResumeFolderInfo = {
    path: '/home/me/Documents/two weeks',
    primary: true,
    isDefault: true,
    missing: false,
}
const OTHER: ResumeFolderInfo = {
    path: '/mnt/sync/Resumes',
    primary: false,
    isDefault: false,
    missing: true,
}

beforeEach(() => {
    api = fakeApi()
    api.listResumeFolders.mockResolvedValue([PRIMARY, OTHER])
    useDeviceSettingsStore().settings = buildDeviceSettings()
})

afterEach(() => wrapper.unmount())

async function mountSettings() {
    wrapper = mount(ResumeFolderSettings)
    await flushPromises()
}

const rows = () => wrapper.findAll('[data-test="resume-folder"]')
const buttonIn = (scope: { findAll: VueWrapper['findAll'] }, label: string) =>
    scope.findAll('button').find((b) => b.text() === label)
const button = (label: string) => buttonIn(wrapper, label)
const dialog = () => wrapper.find('dialog')

describe('the list', () => {
    it('shows the primary first with its buttons, and the others with theirs', async () => {
        await mountSettings()

        const [primary, other] = rows()
        expect(primary.text()).toContain(PRIMARY.path)
        expect(primary.text()).toContain('Primary')
        expect(buttonIn(primary, 'Change…')).toBeDefined()
        expect(buttonIn(primary, 'Use default')).toBeUndefined()
        expect(other.text()).toContain(OTHER.path)
        expect(other.text()).toContain('Not found')
        expect(buttonIn(other, 'Make primary')).toBeDefined()
        expect(buttonIn(other, 'Remove')).toBeDefined()
    })

    it('offers "Use default" while the primary is another folder', async () => {
        api.listResumeFolders.mockResolvedValue([{ ...PRIMARY, isDefault: false }])
        await mountSettings()

        expect(buttonIn(rows()[0], 'Use default')).toBeDefined()
    })

    it('makes a folder primary and removes one, then rereads the list', async () => {
        api.listResumeFolders.mockResolvedValue([PRIMARY, { ...OTHER, missing: false }])
        api.makePrimaryResumeFolder.mockResolvedValue({
            deviceSettings: buildDeviceSettings(),
            moves: [],
        })
        api.removeResumeFolder.mockResolvedValue({
            deviceSettings: buildDeviceSettings(),
            moves: [],
        })
        await mountSettings()

        await buttonIn(rows()[1], 'Make primary')!.trigger('click')
        await flushPromises()
        await buttonIn(rows()[1], 'Remove')!.trigger('click')
        await flushPromises()

        expect(api.makePrimaryResumeFolder).toHaveBeenCalledWith(OTHER.path)
        expect(api.removeResumeFolder).toHaveBeenCalledWith(OTHER.path)
        expect(api.listResumeFolders).toHaveBeenCalledTimes(3)
    })

    it('disables "Make primary" on a folder that can\'t be found, leaving "Remove"', async () => {
        await mountSettings()

        expect(buttonIn(rows()[1], 'Make primary')!.attributes('disabled')).toBeDefined()
        expect(buttonIn(rows()[1], 'Remove')!.attributes('disabled')).toBeUndefined()
    })

    it('moves the stored Resumes tabs to follow their documents', async () => {
        localStorage.setItem(
            'documentTabs',
            JSON.stringify({
                panes: [[['markdown:Acme', 'markdown:.Resumes/Beta']]],
                recent: [],
                preview: null,
            }),
        )
        api.listResumeFolders.mockResolvedValue([PRIMARY, { ...OTHER, missing: false }])
        api.makePrimaryResumeFolder.mockResolvedValue({
            deviceSettings: buildDeviceSettings(),
            moves: [
                { from: '', to: '.two weeks' },
                { from: '.Resumes', to: '' },
            ],
        })
        await mountSettings()

        await buttonIn(rows()[1], 'Make primary')!.trigger('click')
        await flushPromises()

        const stored = JSON.parse(localStorage.getItem('documentTabs')!) as { panes: string[][][] }
        expect(stored.panes).toEqual([[['markdown:.two weeks/Acme', 'markdown:Beta']]])
        localStorage.clear()
    })

    it('shows a refused pick as an error', async () => {
        api.pickResumeFolder.mockRejectedValue(new Error('/x is already a resume folder'))
        await mountSettings()

        await button('Add folder…')!.trigger('click')
        await flushPromises()

        expect(api.pickResumeFolder).toHaveBeenCalledWith('other')
        expect(wrapper.text()).toContain('/x is already a resume folder')
    })
})

describe('a pick that asks first', () => {
    const pick = {
        status: 'confirm' as const,
        token: 'tok',
        folder: '/mnt/sync',
        replaces: ['/mnt/sync/Resumes'],
        large: true,
    }

    it('asks with both reasons, and "Use folder" saves it', async () => {
        api.pickResumeFolder.mockResolvedValue(pick)
        api.confirmResumeFolder.mockResolvedValue({
            deviceSettings: buildDeviceSettings(),
            moves: [],
        })
        await mountSettings()

        await button('Add folder…')!.trigger('click')
        await flushPromises()

        expect(dialog().attributes('open')).toBeDefined()
        expect(dialog().find('h2').text()).toBe('Use the folder that holds them?')
        expect(dialog().find('p').text()).toBe(
            '/mnt/sync includes all its subfolders, so it will be used instead of /mnt/sync/Resumes. ' +
                'It has more than 500 files. two weeks watches every file in a resume folder and keeps a ' +
                'history of its changes, so a folder this full can slow it down.',
        )
        await buttonIn(dialog(), 'Use folder')!.trigger('click')
        await flushPromises()

        expect(api.confirmResumeFolder).toHaveBeenCalledWith('tok')
    })

    it('titles a large folder alone "Use a large folder?", and Cancel saves nothing', async () => {
        api.pickResumeFolder.mockResolvedValue({ ...pick, replaces: [] })
        await mountSettings()

        await buttonIn(rows()[0], 'Change…')!.trigger('click')
        await flushPromises()

        expect(api.pickResumeFolder).toHaveBeenCalledWith('primary')
        expect(dialog().find('h2').text()).toBe('Use a large folder?')
        await buttonIn(dialog(), 'Cancel')!.trigger('click')
        await flushPromises()

        expect(api.confirmResumeFolder).not.toHaveBeenCalled()
    })
})
