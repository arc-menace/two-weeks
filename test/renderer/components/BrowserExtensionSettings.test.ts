// Settings > "Experimental" > "Browser extension": a switch per browser, and what an install that can't connect one shows instead.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import BrowserExtensionSettings from '../../../src/components/settings/BrowserExtensionSettings.vue'
import type { BrowserConnections } from '../../../src/shared/browserExtension'
import { fakeApi, type FakeApi } from '../helpers/api'

type Browsers = Extract<BrowserConnections, { kind: 'browsers' }>
const NONE = { chrome: false, edge: false, firefox: false }
const state = (over: Partial<Browsers> = {}): Browsers => ({
    kind: 'browsers',
    connected: NONE,
    edgeUsesChrome: false,
    mayBeSandboxed: false,
    ...over,
})

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
})
afterEach(() => wrapper.unmount())

async function open(first: BrowserConnections) {
    api.getBrowserConnections.mockResolvedValue(first)
    wrapper = mount(BrowserExtensionSettings)
    await flushPromises()
}

const toggle = (name: string) => wrapper.find(`[role="switch"][aria-label="${name}"]`)

describe('the switches', () => {
    it('connect a browser, and show what is true after', async () => {
        await open(state())
        api.setBrowserConnection.mockResolvedValue(state({ connected: { ...NONE, chrome: true } }))
        await toggle('Chrome').trigger('click')
        await flushPromises()
        expect(api.setBrowserConnection).toHaveBeenCalledExactlyOnceWith({
            browser: 'chrome',
            on: true,
        })
        expect(toggle('Chrome').attributes('aria-checked')).toBe('true')
        expect(toggle('Edge').attributes('aria-checked')).toBe('false')
        expect(wrapper.text()).not.toContain('Restart Firefox')
    })

    it('clicked quickly are both saved', async () => {
        await open(state())
        api.setBrowserConnection.mockResolvedValue(state())
        void toggle('Chrome').trigger('click')
        void toggle('Edge').trigger('click')
        await flushPromises()
        expect(api.setBrowserConnection.mock.calls).toEqual([
            [{ browser: 'chrome', on: true }],
            [{ browser: 'edge', on: true }],
        ])
    })

    it('ask for a Firefox restart only once it is on', async () => {
        await open(state())
        api.setBrowserConnection.mockResolvedValue(state({ connected: { ...NONE, firefox: true } }))
        await toggle('Firefox').trigger('click')
        await flushPromises()
        expect(wrapper.find('[role="status"]').text()).toBe('Restart Firefox to finish connecting.')
        api.setBrowserConnection.mockResolvedValue(state())
        await toggle('Firefox').trigger('click')
        await flushPromises()
        expect(wrapper.find('[role="status"]').exists()).toBe(false)
    })

    it('stay as they were under the reason a change failed', async () => {
        await open(state())
        api.setBrowserConnection.mockRejectedValue(new Error('No luck.'))
        await toggle('Edge').trigger('click')
        await flushPromises()
        expect(wrapper.find('[role="alert"]').text()).toBe('No luck.')
        expect(toggle('Edge').attributes('aria-checked')).toBe('false')
    })
})

describe('the notes', () => {
    it.each<[Partial<Browsers>, string]>([
        [{ edgeUsesChrome: true }, 'Edge connects through Chrome while Chrome is on.'],
        [{ mayBeSandboxed: true }, 'installed as a Snap or Flatpak may not be able to connect.'],
    ])('show for %j only', async (over, text) => {
        await open(state())
        expect(wrapper.text()).not.toContain(text)
        wrapper.unmount()
        await open(state(over))
        expect(wrapper.text()).toContain(text)
    })
})

it('warns that a security check can be saved in place of a listing', async () => {
    await open(state())
    expect(wrapper.text()).toContain('Known issue: some job sites, such as Jobright,')
})

it('greys out the switches in a dev build, under the reason and the known issue', async () => {
    await open({ kind: 'unsupported' })
    expect(wrapper.text()).toContain('Browsers can only connect to the installed app.')
    expect(wrapper.text()).toContain('Known issue:')
    for (const name of ['Chrome', 'Edge', 'Firefox']) {
        expect(toggle(name).attributes('disabled')).toBeDefined()
        expect(toggle(name).attributes('aria-checked')).toBe('false')
        await toggle(name).trigger('click')
    }
    await flushPromises()
    expect(api.setBrowserConnection).not.toHaveBeenCalled()
})

it('has no switches when the Mac app is outside Applications', async () => {
    await open({ kind: 'moveToApplications' })
    expect(wrapper.text()).toContain('Move two weeks to your Applications folder')
    expect(wrapper.find('[role="switch"]').exists()).toBe(false)
})
