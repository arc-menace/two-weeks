// Settings → Company links: a switch per network, shown by the network's name but named
// "Show … links", and a click on the name flips it (sc-706).
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it } from 'vitest'
import ProfileLinkSettings from '../../../src/components/settings/ProfileLinkSettings.vue'
import type { SocialNetwork } from '../../../src/shared/companyProfile'
import { useUserStore } from '../../../src/store/user'
import { fakeApi, savedUserPatch, type FakeApi } from '../helpers/api'
import { buildUser } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
    api.updateUser.mockImplementation(savedUserPatch)
})

afterEach(() => wrapper.unmount())

async function mountSettings(hiddenProfileLinks: SocialNetwork[] = []) {
    useUserStore().user = { ...buildUser(), hiddenProfileLinks }
    wrapper = mount(ProfileLinkSettings, { attachTo: document.body })
    await flushPromises()
}

const row = (name: string) => wrapper.findAll('label').find((l) => l.text() === name)!

it('shows the network name and names the switch for showing its links', async () => {
    await mountSettings(['github'])
    const github = row('GitHub').get('[role="switch"]')
    expect(github.attributes('aria-label')).toBe('Show GitHub links')
    expect(github.attributes('aria-checked')).toBe('false')
    expect(row('LinkedIn').get('[role="switch"]').attributes('aria-checked')).toBe('true')
})

it('hides a network when its name is clicked', async () => {
    await mountSettings(['github'])
    ;(row('LinkedIn').get('span').element as HTMLElement).click()
    await flushPromises()
    expect(api.updateUser.mock.calls.at(-1)![0].hiddenProfileLinks).toEqual(['github', 'linkedin'])
})
