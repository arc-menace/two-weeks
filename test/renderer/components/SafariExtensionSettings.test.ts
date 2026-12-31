// The Safari extension under Settings > "Experimental": the button, and what shows where there is nothing to turn on.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it } from 'vitest'
import SafariExtensionSettings from '../../../src/components/settings/SafariExtensionSettings.vue'
import type { SafariExtensionState } from '../../../src/shared/safariExtension'
import { fakeApi, type FakeApi } from '../helpers/api'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
})
afterEach(() => wrapper.unmount())

async function open(state: SafariExtensionState) {
    api.getSafariExtension.mockResolvedValue(state)
    wrapper = mount(SafariExtensionSettings)
    await flushPromises()
}

it("opens Safari's settings, and says when it can't", async () => {
    await open({ kind: 'ready' })
    const button = wrapper.get('button')
    expect(button.text()).toBe('Open Safari settings…')
    await button.trigger('click')
    await flushPromises()
    expect(api.openSafariExtensionSettings).toHaveBeenCalledOnce()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)

    api.openSafariExtensionSettings.mockRejectedValue(new Error('Not opened.'))
    await button.trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toBe('Not opened.')
})

it('greys out the button in a dev build', async () => {
    await open({ kind: 'unsupported' })
    expect(wrapper.get('p').text()).toBe('The Safari extension comes with the installed app.')
    expect(wrapper.get('button').attributes('disabled')).toBeDefined()
})

it.each<[SafariExtensionState, string]>([
    [
        { kind: 'moveToApplications' },
        'Move two weeks to your Applications folder to use its Safari extension.',
    ],
    [
        { kind: 'oldSafari', version: '17.6' },
        'The Safari extension needs Safari 18.4 or later, and this Mac has 17.6. Update Safari or macOS to use it.',
    ],
])('explains %j without a button', async (state, text) => {
    await open(state)
    expect(wrapper.get('p').text()).toBe(text)
    expect(wrapper.find('button').exists()).toBe(false)
})
