// The Settings page's sections: one with nothing to change leaves the page and both ways to jump to it.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import SettingsPage from '../../../src/pages/SettingsPage.vue'
import type { CommandLineState } from '../../../src/shared/commandLine'
import { fakeApi, type FakeApi } from '../helpers/api'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
})
afterEach(() => wrapper.unmount())

async function open(state: CommandLineState) {
    api.getCommandLine.mockResolvedValue(state)
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [{ path: '/', component: { render: () => null } }],
    })
    // Only the page's own layout is under test, so the other sections stay empty
    wrapper = mount(SettingsPage, {
        shallow: true,
        global: {
            plugins: [router],
            stubs: { SettingsGroup: false, SettingsRail: false, CommandLineSettings: false },
        },
    })
    await flushPromises()
}

const railEntries = () => wrapper.findAll('nav a').map((a) => a.attributes('href'))
function jumpOptions() {
    const select = wrapper.getComponent({ name: 'SelectField' })
    return (select.props('options') as { value: string }[]).map((o) => o.value)
}

it.each<[CommandLineState, boolean]>([
    [{ kind: 'package', shortName: 'tw' }, false],
    [{ kind: 'unsupported' }, false],
    [{ kind: 'moveToApplications' }, true],
])('with %j, "Command line" shows: %s', async (state, shows) => {
    await open(state)
    expect(wrapper.find('#command-line').exists()).toBe(shows)
    expect(railEntries().includes('#command-line')).toBe(shows)
    expect(jumpOptions().includes('command-line')).toBe(shows)
    expect(railEntries()).toContain('#data')
})
