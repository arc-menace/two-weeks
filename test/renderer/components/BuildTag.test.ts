// The "beta" or "dev" tag beside the logo.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import BuildTag from '../../../src/components/layout/BuildTag.vue'
import { fakeApi } from '../helpers/api'

let wrapper: VueWrapper

async function mountIn(dev: boolean, version: string) {
    vi.stubEnv('DEV', dev)
    fakeApi().getAppVersion.mockResolvedValue(version)
    wrapper = mount(BuildTag)
    await flushPromises()
}

afterEach(() => {
    wrapper.unmount()
    vi.unstubAllEnvs()
})

describe('BuildTag', () => {
    // covers APP-20
    it('reads "beta" in a packaged pre-release', async () => {
        await mountIn(false, '1.0.0-beta.3')
        expect(wrapper.text()).toBe('beta')
    })

    // covers APP-20
    it('reads "dev" in a dev build, whatever the version', async () => {
        await mountIn(true, '1.0.0-beta.3')
        expect(wrapper.text()).toBe('dev')
    })

    // covers APP-20
    it('shows nothing in a stable build', async () => {
        await mountIn(false, '1.0.0')
        expect(wrapper.find('span').exists()).toBe(false)
    })
})
