// Settings → AI: the interview's and the resume editor's model and thinking level, the same
// device settings their own pickers save.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import AiTaskModelSetting from '../../../src/components/settings/AiTaskModelSetting.vue'
import SelectField from '../../../src/components/ui/SelectField.vue'
import type { AiPromptTaskId } from '../../../src/shared/aiPrompts'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { fakeApi, type FakeApi, savedDevicePatch } from '../helpers/api'
import { buildAiProvider, buildDeviceSettings } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
    api.listAiProviders.mockResolvedValue([buildAiProvider()])
    api.updateDeviceSettings.mockImplementation(savedDevicePatch)
})

afterEach(() => {
    wrapper.unmount()
})

async function mountSetting(task: AiPromptTaskId, settings = {}) {
    const store = useDeviceSettingsStore()
    store.settings = buildDeviceSettings({ aiFeaturesEnabled: true, ...settings })
    await store.loadAiProviders()
    wrapper = mount(AiTaskModelSetting, {
        props: { task, title: 'Interview', hint: 'Used by things.', idPrefix: 'setting' },
    })
    await flushPromises()
}

const selects = () => wrapper.findAllComponents(SelectField)
const values = () => selects().map((s) => s.props('modelValue'))
async function pick(index: number, value: string) {
    selects()[index].vm.$emit('update:modelValue', value)
    await flushPromises()
}

describe('the interview', () => {
    it("shows its own model and thinking level, falling back to the provider's default", async () => {
        await mountSetting('work-experience-interview', {
            interviewAiModel: null,
            interviewAiEffort: 'high',
        })
        expect(values()).toEqual(['sonnet', 'high'])
        expect(selects()[0].find('button').attributes('aria-label')).toBe('Interview model')
    })

    it('saves a picked level and model to its own settings', async () => {
        await mountSetting('work-experience-interview')
        await pick(1, 'max')
        expect(api.updateDeviceSettings).toHaveBeenLastCalledWith({ interviewAiEffort: 'max' })
        await pick(0, 'haiku')
        expect(api.updateDeviceSettings).toHaveBeenLastCalledWith({ interviewAiModel: 'haiku' })
    })

    it('ignores a model or level the provider does not offer', async () => {
        await mountSetting('work-experience-interview')
        await pick(0, 'made-up')
        await pick(1, 'extreme')
        expect(api.updateDeviceSettings).not.toHaveBeenCalled()
    })

    it('hides the thinking level for a model without one', async () => {
        await mountSetting('work-experience-interview', { interviewAiModel: 'haiku' })
        expect(values()).toEqual(['haiku'])
    })
})

describe('a limited model', () => {
    const warning = 'Haiku may be too slow or unreliable for this. Pick a larger model if it fails.'

    it('warns while one is picked, and not otherwise', async () => {
        await mountSetting('work-experience-interview')
        expect(wrapper.text()).not.toContain(warning)
        await pick(0, 'haiku')
        expect(wrapper.find('[role="status"]').text()).toBe(warning)
    })
})

describe('the resume editor', () => {
    it('shows and saves the writing settings', async () => {
        await mountSetting('resume-chat', { resumeAiModel: null, resumeAiEffort: 'medium' })
        expect(values()).toEqual(['sonnet', 'medium'])
        await pick(0, 'haiku')
        expect(api.updateDeviceSettings).toHaveBeenLastCalledWith({ resumeAiModel: 'haiku' })
    })
})
