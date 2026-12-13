// Settings → AI → Local model server: the context size, a preset or a custom whole number of K,
// with an invalid custom size left unsaved, and off for a server that isn't Ollama.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import LocalAiSettings from '../../../src/components/settings/LocalAiSettings.vue'
import SelectField from '../../../src/components/ui/SelectField.vue'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { fakeApi, type FakeApi, savedDevicePatch } from '../helpers/api'
import { buildAiProvider, buildDeviceSettings } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
    api.updateDeviceSettings.mockImplementation(savedDevicePatch)
})

afterEach(() => wrapper.unmount())

async function mountSettings(localAiContextTokens = 32_768, version: string | null = '0.12.0') {
    const store = useDeviceSettingsStore()
    store.settings = buildDeviceSettings({
        aiFeaturesEnabled: true,
        aiProvider: 'local',
        localAiContextTokens,
    })
    store.aiProviders = [buildAiProvider({ id: 'local', installed: true, version })]
    wrapper = mount(LocalAiSettings)
    await flushPromises()
}

const contextSelect = () =>
    wrapper
        .findAllComponents(SelectField)
        .find((s) => s.props('id') === 'settings-local-ai-context')!
const customField = () => wrapper.find('#settings-local-ai-context-custom')
const saved = () => useDeviceSettingsStore().settings!.localAiContextTokens
async function pick(value: string) {
    contextSelect().vm.$emit('update:modelValue', value)
    await flushPromises()
}
async function typeK(value: string) {
    await customField().setValue(value)
    await flushPromises()
}

describe('context size', () => {
    it('offers 32K, 64K, 128K and Custom, with no field until Custom is picked', async () => {
        await mountSettings()
        expect(contextSelect().props('options')).toEqual([
            { value: '32768', label: '32K' },
            { value: '65536', label: '64K' },
            { value: '131072', label: '128K' },
            { value: 'custom', label: 'Custom' },
        ])
        expect(contextSelect().props('modelValue')).toBe('32768')
        expect(customField().exists()).toBe(false)
    })

    it('saves a preset when picked', async () => {
        await mountSettings()
        await pick('131072')
        expect(api.updateDeviceSettings).toHaveBeenLastCalledWith({ localAiContextTokens: 131_072 })
        expect(saved()).toBe(131_072)
    })

    it('opens Custom at the saved size and saves nothing until it changes', async () => {
        await mountSettings(65_536)
        await pick('custom')
        expect((customField().element as HTMLInputElement).value).toBe('64')
        expect(api.updateDeviceSettings).not.toHaveBeenCalled()

        await typeK('200')
        expect(api.updateDeviceSettings).toHaveBeenLastCalledWith({ localAiContextTokens: 204_800 })
        expect(saved()).toBe(204_800)
    })

    it('shows a saved size that is not a preset as Custom', async () => {
        await mountSettings(204_800)
        expect(contextSelect().props('modelValue')).toBe('custom')
        expect((customField().element as HTMLInputElement).value).toBe('200')
    })

    it.each(['16', '2048', '40.5', ''])(
        'leaves %j unsaved with the range under the field',
        async (k) => {
            await mountSettings()
            await pick('custom')
            await typeK(k)
            expect(wrapper.text()).toContain('Use a whole number of K from 32K to 1024K.')
            expect(api.updateDeviceSettings).not.toHaveBeenCalled()
            expect(saved()).toBe(32_768)
        },
    )
})

describe('a server that is not Ollama', () => {
    const NOTE =
        "This server isn't Ollama, so this setting does nothing. Set the context length where the model is loaded, like LM Studio's load settings."

    it('says the setting does nothing there and turns it off', async () => {
        await mountSettings(32_768, null)
        expect(wrapper.text()).toContain(NOTE)
        expect(contextSelect().props('disabled')).toBe(true)
    })

    it('leaves it on for Ollama', async () => {
        await mountSettings()
        expect(wrapper.text()).toContain('Ollama only.')
        expect(wrapper.text()).not.toContain(NOTE)
        expect(contextSelect().props('disabled')).toBe(false)
    })
})
