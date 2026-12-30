// The company page's research button while web search is not allowed: disabled, with why and the way to fix it.
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import CompanyResearchStatus from '../../../src/components/company/CompanyResearchStatus.vue'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { fakeApi } from '../helpers/api'
import { buildAiProvider, buildCompany, buildDeviceSettings } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

beforeEach(() => {
    fakeApi().getResearchJobs.mockResolvedValue([])
})

async function mountWithWebSearchOff() {
    const device = useDeviceSettingsStore()
    const provider = buildAiProvider()
    device.settings = buildDeviceSettings({
        aiFeaturesEnabled: true,
        aiProvider: provider.id,
        aiWebSearchEnabled: false,
    })
    device.aiProviders = [provider]
    const wrapper = mount(CompanyResearchStatus, {
        props: { company: buildCompany({ researchedAt: null }) },
        global: { stubs: { RouterLink: RouterLinkStub } },
    })
    await flushPromises()
    return wrapper
}

describe('the research button', () => {
    // covers CO-43
    it('is disabled with the reason and a settings link while web search is off', async () => {
        const wrapper = await mountWithWebSearchOff()
        const button = wrapper.get('button')
        expect(button.text()).toBe('Research with AI')
        expect(button.attributes('disabled')).toBeDefined()

        const reason = wrapper.get(`[id="${button.attributes('aria-describedby')}"]`)
        expect(reason.text()).toContain('Research needs web search, which is turned off.')
        const link = wrapper.getComponent(RouterLinkStub)
        expect(link.text()).toBe('Turn on "Allow web search" in Settings')
        expect(link.props('to')).toBe('/settings#ai')
    })

    // covers CO-26
    it('works as soon as web search is turned on', async () => {
        const wrapper = await mountWithWebSearchOff()
        useDeviceSettingsStore().settings!.aiWebSearchEnabled = true
        await flushPromises()
        expect(wrapper.get('button').attributes('disabled')).toBeUndefined()
        expect(wrapper.text()).not.toContain('turned off')
    })
})
