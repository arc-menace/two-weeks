// Settings → Theme: Light, Dark and System, where System clears the saved theme so the app follows the OS.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import ThemeSetting from '../../../src/components/settings/ThemeSetting.vue'
import type { Theme } from '../../../src/models'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { fakeApi, type FakeApi, savedDevicePatch } from '../helpers/api'
import { buildDeviceSettings } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
    api.updateDeviceSettings.mockImplementation(savedDevicePatch)
})

afterEach(() => {
    wrapper.unmount()
})

function mountWith(theme: Theme | null) {
    useDeviceSettingsStore().settings = buildDeviceSettings({ theme })
    wrapper = mount(ThemeSetting)
}

const radio = (label: string) => wrapper.findAll('[role="radio"]').find((r) => r.text() === label)!
const checkedLabel = () =>
    wrapper
        .findAll('[role="radio"]')
        .find((r) => r.attributes('aria-checked') === 'true')
        ?.text()

describe('ThemeSetting', () => {
    // covers SET-1
    it('offers Light, Dark and System', () => {
        mountWith(null)
        expect(wrapper.findAll('[role="radio"]').map((r) => r.text())).toEqual([
            'Light',
            'Dark',
            'System',
        ])
    })

    // covers SET-1
    it('selects System when no theme is saved', () => {
        mountWith(null)
        expect(checkedLabel()).toBe('System')
    })

    // covers SET-1
    it('selects the saved theme', () => {
        mountWith('dark')
        expect(checkedLabel()).toBe('Dark')
    })

    // covers SET-1
    it('saves a picked theme', async () => {
        mountWith(null)
        await radio('Dark').trigger('click')
        await flushPromises()
        expect(api.updateDeviceSettings).toHaveBeenCalledWith(
            expect.objectContaining({ theme: 'dark' }),
        )
        expect(checkedLabel()).toBe('Dark')
    })

    // covers SET-1, APP-6
    it('clears the saved theme when System is picked', async () => {
        mountWith('dark')
        await radio('System').trigger('click')
        await flushPromises()
        expect(api.updateDeviceSettings).toHaveBeenCalledWith(
            expect.objectContaining({ theme: null }),
        )
        expect(useDeviceSettingsStore().settings?.theme).toBeNull()
        expect(checkedLabel()).toBe('System')
    })

    it('saves nothing when the selected choice is clicked again', async () => {
        mountWith('light')
        await radio('Light').trigger('click')
        await flushPromises()
        expect(api.updateDeviceSettings).not.toHaveBeenCalled()
    })
})
