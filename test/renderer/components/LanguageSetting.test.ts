// Settings → Language: each language named in itself, and a pick saves before the page reloads into it.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LanguageSetting from '../../../src/components/settings/LanguageSetting.vue'
import SelectField from '../../../src/components/ui/SelectField.vue'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { fakeApi, savedDevicePatch, type FakeApi } from '../helpers/api'
import { buildDeviceSettings } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let api: FakeApi
let wrapper: VueWrapper
const reload = vi.hoisted(() => vi.fn())
vi.mock('../../../src/composables/reloadPage', () => ({ reloadPage: reload }))

beforeEach(() => {
    api = fakeApi()
    api.updateDeviceSettings.mockImplementation(savedDevicePatch)
    reload.mockReset()
    useDeviceSettingsStore().settings = buildDeviceSettings()
    wrapper = mount(LanguageSetting)
})

afterEach(() => {
    wrapper.unmount()
})

const select = () => wrapper.getComponent(SelectField)

describe('LanguageSetting', () => {
    // covers SET-110
    it('shows English until a language is picked', () => {
        expect(select().props('modelValue')).toBe('en')
        expect(wrapper.findAll('[role="option"]').map((o) => o.text())).toEqual([
            'English',
            'Deutsch',
            'Español (México)',
            'Français',
        ])
    })

    // covers SET-110
    it('saves the pick, then reloads', async () => {
        api.updateDeviceSettings.mockImplementation((patch) => {
            expect(reload).not.toHaveBeenCalled()
            return savedDevicePatch(patch)
        })
        select().vm.$emit('update:modelValue', 'fr')
        await flushPromises()
        expect(api.updateDeviceSettings).toHaveBeenCalledWith({ language: 'fr' })
        expect(reload).toHaveBeenCalledOnce()
    })

    // covers SET-110
    it('does nothing for the language already showing', async () => {
        select().vm.$emit('update:modelValue', 'en')
        await flushPromises()
        expect(api.updateDeviceSettings).not.toHaveBeenCalled()
        expect(reload).not.toHaveBeenCalled()
    })
})
