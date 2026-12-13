// Settings → About: the version, license, terms and device lines, the update row, the pandoc/typst
// rows and the license and notices dialogs.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import AboutSettings from '../../../src/components/settings/AboutSettings.vue'
import type { UpdateState } from '../../../src/shared/appUpdate'
import type { RenderToolsStatus } from '../../../src/shared/render'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { useUserStore } from '../../../src/store/user'
import { fakeApi, savedDevicePatch, type FakeApi } from '../helpers/api'
import { buildDeviceSettings, buildUser } from '../helpers/models'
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

const WORKING: RenderToolsStatus = {
    pandoc: { ok: true, version: '3.12.1' },
    typst: { ok: true, version: '0.15.1' },
}

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
    api.getAppVersion.mockResolvedValue('1.0.0')
    api.getDeviceIdPrefix.mockResolvedValue('0f1e2d3c')
    api.getRenderToolsStatus.mockResolvedValue(WORKING)
    api.getUpdateState.mockResolvedValue({ kind: 'unsupported' })
})

afterEach(() => {
    wrapper.unmount()
})

async function mountAbout() {
    wrapper = mount(AboutSettings)
    await flushPromises()
}

const rows = () =>
    wrapper.findAll('li').map((li) =>
        li
            .findAll('span')
            .map((span) => span.text())
            .join(' '),
    )
const button = (label: string) => wrapper.findAll('button').find((b) => b.text() === label)!
const dialog = () => wrapper.find('dialog')

describe('the tool rows', () => {
    it('read "Checking…" until the check answers', () => {
        api.getRenderToolsStatus.mockReturnValue(new Promise(() => {}))
        void mountAbout()
        expect(rows()).toEqual(['pandoc Checking…', 'typst Checking…'])
    })

    it('show the version line and each version', async () => {
        await mountAbout()
        expect(wrapper.text()).toContain(
            'two weeks 1.0.0. Resumes render to PDF with the bundled pandoc and typst.',
        )
        expect(rows()).toEqual(['pandoc 3.12.1', 'typst 0.15.1'])
    })

    it("show a failed tool's reason in red", async () => {
        api.getRenderToolsStatus.mockResolvedValue({
            ...WORKING,
            typst: { ok: false, error: 'Not found at C:\\vendor\\typst.exe' },
        })
        await mountAbout()
        expect(rows()[1]).toBe("typst Can't run: Not found at C:\\vendor\\typst.exe")
        expect(wrapper.findAll('li')[1].find('.text-danger').exists()).toBe(true)
        expect(wrapper.findAll('li')[0].find('.text-danger').exists()).toBe(false)
    })

    it('show the reason on both rows when the check itself fails', async () => {
        api.getRenderToolsStatus.mockRejectedValue(
            new Error("Error invoking remote method 'renderTools:status': Error: boom"),
        )
        await mountAbout()
        expect(rows()).toEqual(["pandoc Can't run: boom", "typst Can't run: boom"])
    })

    it("don't wait on the app version", async () => {
        api.getAppVersion.mockReturnValue(new Promise(() => {}))
        await mountAbout()
        expect(rows()).toEqual(['pandoc 3.12.1', 'typst 0.15.1'])
    })
})

describe('the license and terms lines', () => {
    const sourceLink = () => wrapper.findAll('a').find((a) => a.text() === 'Source code')

    it('link the source for this version', async () => {
        await mountAbout()
        expect(wrapper.text()).toContain(
            'Free software under the GNU Affero General Public License, version 3 or later.',
        )
        expect(sourceLink()!.attributes('href')).toBe(
            'https://github.com/arc-menace/two-weeks/tree/v1.0.0',
        )
        expect(sourceLink()!.attributes('target')).toBe('_blank')
    })

    it('hide the source link until the version loads', async () => {
        api.getAppVersion.mockReturnValue(new Promise(() => {}))
        await mountAbout()
        expect(sourceLink()).toBeUndefined()
    })

    it('show when the terms were accepted', async () => {
        const at = new Date(2026, 9, 3)
        useUserStore().user = buildUser({ acceptedTosTimeStamp: at })
        await mountAbout()
        const day = at.toLocaleDateString(undefined, { dateStyle: 'long' })
        expect(wrapper.text()).toContain(`Terms accepted on ${day}.`)
    })

    it('say so when the terms were never accepted', async () => {
        useUserStore().user = buildUser({ acceptedTosTimeStamp: null })
        await mountAbout()
        expect(wrapper.text()).toContain('Terms not accepted yet.')
    })
})

describe('the device line', () => {
    it('shows the device id prefix', async () => {
        await mountAbout()
        expect(wrapper.text()).toContain('Device ID: 0f1e2d3c')
    })

    it('is hidden until the prefix loads', async () => {
        api.getDeviceIdPrefix.mockReturnValue(new Promise(() => {}))
        await mountAbout()
        expect(wrapper.text()).not.toContain('Device ID')
    })
})

describe('the license dialog', () => {
    it('opens with the license text', async () => {
        api.getLicense.mockResolvedValue('GNU AFFERO GENERAL PUBLIC LICENSE')
        await mountAbout()
        await button('License').trigger('click')
        await flushPromises()
        expect(dialog().attributes('open')).toBeDefined()
        expect(dialog().find('h2').text()).toBe('License')
        expect(dialog().find('pre').text()).toBe('GNU AFFERO GENERAL PUBLIC LICENSE')
    })

    it('keeps its text apart from the notices', async () => {
        api.getLicense.mockResolvedValue('license')
        api.getThirdPartyNotices.mockResolvedValue('notices')
        await mountAbout()
        await button('License').trigger('click')
        await flushPromises()
        await button('Close').trigger('click')
        await button('Third-party notices').trigger('click')
        await flushPromises()
        expect(dialog().find('h2').text()).toBe('Third-party notices')
        expect(dialog().find('pre').text()).toBe('notices')
    })
})

describe('the notices dialog', () => {
    it('opens with the notices text and closes on Close', async () => {
        api.getThirdPartyNotices.mockResolvedValue('pandoc 3.12.1\nGPL-2.0-or-later')
        await mountAbout()
        await button('Third-party notices').trigger('click')
        await flushPromises()
        expect(dialog().attributes('open')).toBeDefined()
        expect(dialog().find('h2').text()).toBe('Third-party notices')
        expect(dialog().find('pre').text()).toBe('pandoc 3.12.1\nGPL-2.0-or-later')

        await button('Close').trigger('click')
        expect(dialog().attributes('open')).toBeUndefined()
    })

    it('reads the notices only once', async () => {
        api.getThirdPartyNotices.mockResolvedValue('notices')
        await mountAbout()
        await button('Third-party notices').trigger('click')
        await flushPromises()
        await button('Close').trigger('click')
        await button('Third-party notices').trigger('click')
        await flushPromises()
        expect(api.getThirdPartyNotices).toHaveBeenCalledTimes(1)
    })

    it('shows the error when the notices cannot be read', async () => {
        api.getThirdPartyNotices.mockRejectedValue(
            new Error(
                "Error invoking remote method 'app:thirdPartyNotices': Error: Missing third-party notices: /x",
            ),
        )
        await mountAbout()
        await button('Third-party notices').trigger('click')
        await flushPromises()
        expect(dialog().find('.text-danger').text()).toBe('Missing third-party notices: /x')
        expect(dialog().find('pre').exists()).toBe(false)
    })
})

describe('updates', () => {
    const RELEASE_URL = 'https://github.com/o/r/releases/tag/v1.1.0'
    const status = () => wrapper.find('[role="status"]').text()
    const hasButton = (label: string) => wrapper.findAll('button').some((b) => b.text() === label)

    async function mountWith(state: UpdateState) {
        api.getUpdateState.mockResolvedValue(state)
        await mountAbout()
    }

    // covers SET-97
    it.each<[UpdateState, string]>([
        [{ kind: 'checking' }, 'Checking for updates…'],
        [{ kind: 'upToDate' }, 'two weeks is up to date.'],
        [{ kind: 'downloading' }, 'Downloading an update…'],
        [{ kind: 'ready', version: '1.1.0' }, 'Version 1.1.0 is ready to install.'],
        [{ kind: 'ready', version: null }, 'An update is ready to install.'],
        [{ kind: 'available', version: '1.1.0', url: RELEASE_URL }, 'Version 1.1.0 is available.'],
        [{ kind: 'failed' }, "Couldn't check for updates. Check your connection and try again."],
    ])('reads the status for %o', async (state, text) => {
        await mountWith(state)
        expect(status()).toBe(text)
    })

    // covers SET-97
    it('checks on "Check for updates" and follows what main pushes', async () => {
        api.checkForUpdates.mockResolvedValue()
        await mountWith({ kind: 'idle' })
        await button('Check for updates').trigger('click')
        expect(api.checkForUpdates).toHaveBeenCalledOnce()
        api.emit('onUpdateStateChanged', { kind: 'upToDate' })
        await flushPromises()
        expect(status()).toBe('two weeks is up to date.')
    })

    // covers SET-97
    it('installs on "Restart to update" once one is ready', async () => {
        api.installUpdate.mockResolvedValue()
        await mountWith({ kind: 'ready', version: '1.1.0' })
        expect(hasButton('Check for updates')).toBe(false)
        await button('Restart to update').trigger('click')
        expect(api.installUpdate).toHaveBeenCalledOnce()
    })

    // covers SET-97
    it('links "Download" to the release page on a platform that only notifies', async () => {
        await mountWith({ kind: 'available', version: '1.1.0', url: RELEASE_URL })
        const download = wrapper.findAll('a').find((a) => a.text() === 'Download')!
        expect(download.attributes('href')).toBe(RELEASE_URL)
    })

    // covers SET-97
    it('says a dev build never checks, with no button or switch', async () => {
        await mountWith({ kind: 'unsupported' })
        expect(status()).toBe('Updates are checked in the installed app only.')
        expect(hasButton('Check for updates')).toBe(false)
        expect(wrapper.find('[role="switch"]').exists()).toBe(false)
    })

    // covers SET-97
    it('shows no update line until main answers, so an installed build never reads as dev', async () => {
        api.getUpdateState.mockReturnValue(new Promise(() => {}))
        await mountAbout()
        expect(wrapper.find('[role="status"]').exists()).toBe(false)
        expect(hasButton('Check for updates')).toBe(false)
        api.emit('onUpdateStateChanged', { kind: 'upToDate' })
        await flushPromises()
        expect(status()).toBe('two weeks is up to date.')
    })

    // covers SET-98
    it('saves the automatic switch to this device', async () => {
        useDeviceSettingsStore().settings = buildDeviceSettings({ updateChecksEnabled: true })
        api.updateDeviceSettings.mockImplementation(savedDevicePatch)
        await mountWith({ kind: 'idle' })
        const toggle = wrapper.find('[role="switch"][aria-label="Check for updates automatically"]')
        expect(toggle.attributes('aria-checked')).toBe('true')
        await toggle.trigger('click')
        expect(api.updateDeviceSettings).toHaveBeenCalledWith({ updateChecksEnabled: false })
    })
})
