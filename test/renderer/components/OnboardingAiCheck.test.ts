// Onboarding's check for AI tools: how long it shows, and which check answers.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import AiFeaturesStep from '../../../src/components/onboarding/AiFeaturesStep.vue'
import { AI_SCAN } from '../../../src/components/onboarding/aiScanTiming'
import Onboarding from '../../../src/pages/OnboardingPage.vue'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildAiProvider, buildDeviceSettings, buildUser } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

vi.mock('vue-router', async (original) => ({
    ...(await original<object>()),
    useRouter: () => ({ replace: vi.fn() }),
}))

// Hoisted: theme.ts reads it at import, and jsdom has none.
const motion = vi.hoisted(() => {
    const state = { reduced: false }
    window.matchMedia = ((query: string) => ({
        get matches() {
            return query.includes('reduced-motion') && state.reduced
        },
        addEventListener: () => {},
    })) as unknown as typeof window.matchMedia
    return state
})

usePiniaPerTest()

const LOOKING = 'Looking for AI tools on this computer…'
let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    motion.reduced = false
    api = fakeApi()
    api.listAiProviders.mockResolvedValue([buildAiProvider()])
    api.updateUser.mockResolvedValue(buildUser())
    const settings = buildDeviceSettings({ aiFeaturesEnabled: true })
    api.updateDeviceSettings.mockResolvedValue(settings)
    useDeviceSettingsStore().settings = settings
})

afterEach(() => {
    wrapper.unmount()
    vi.useRealTimers()
})

const nextButton = () => wrapper.findAll('button').at(-1)!

/** AI is already on for this user, so the check starts as the page mounts. */
async function openAiStep() {
    wrapper = mount(Onboarding, {
        global: { stubs: { WelcomeStep: true, ThemeToggle: true, LanguageSetting: true } },
    })
    await nextButton().trigger('click')
    await wrapper.find('input[type="checkbox"]').setValue(true)
    await nextButton().trigger('click')
    await flushPromises()
    await nextButton().trigger('click')
    expect(wrapper.findComponent(AiFeaturesStep).exists()).toBe(true)
}

it('holds a quick check on screen, then shows what it found', async () => {
    await openAiStep()
    expect(wrapper.text()).toContain(LOOKING)
    expect(wrapper.text()).not.toContain('Pick an AI provider')

    await vi.advanceTimersByTimeAsync(AI_SCAN.minMs)
    expect(wrapper.text()).not.toContain(LOOKING)
    expect(wrapper.find('[role="radio"][aria-checked="true"]').text()).toContain('Claude Code')
})

it('does not hold the check with reduced motion', async () => {
    motion.reduced = true
    await openAiStep()
    await vi.advanceTimersByTimeAsync(0)
    expect(wrapper.text()).toContain('Pick an AI provider')
})

it('lets only the newest check answer', async () => {
    await openAiStep()
    await vi.advanceTimersByTimeAsync(AI_SCAN.minMs / 2)
    wrapper.findComponent(AiFeaturesStep).vm.$emit('refresh')
    await vi.advanceTimersByTimeAsync(AI_SCAN.minMs / 2)
    expect(wrapper.text()).toContain(LOOKING)
    await vi.advanceTimersByTimeAsync(AI_SCAN.minMs / 2)
    expect(wrapper.text()).toContain('Pick an AI provider')
})
