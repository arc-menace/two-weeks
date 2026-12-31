// Settings > "Experimental": its settings show only while its switch is on, which hides them without undoing them.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeApi, type FakeApi } from '../helpers/api'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    localStorage.clear()
    api = fakeApi()
    api.getBrowserConnections.mockResolvedValue({
        kind: 'browsers',
        connected: { chrome: true, edge: false, firefox: false },
        edgeUsesChrome: false,
        mayBeSandboxed: false,
    })
    api.getSafariExtension.mockResolvedValue({ kind: 'ready' })
})
afterEach(() => {
    wrapper.unmount()
    vi.doUnmock('../../../src/composables/macFullScreen')
})

/** Loaded anew each time, as after a restart, since the choice is read once. */
async function open(isMac = false) {
    vi.resetModules()
    vi.doMock('../../../src/composables/macFullScreen', () => ({ isMac }))
    const page = await import('../../../src/components/settings/ExperimentalSettings.vue')
    wrapper = mount(page.default)
    await flushPromises()
}

const toggle = (name: string) => wrapper.find(`[role="switch"][aria-label="${name}"]`)

describe('the switch', () => {
    it('is off at first, with nothing under it', async () => {
        await open()
        expect(toggle('Experimental').attributes('aria-checked')).toBe('false')
        expect(wrapper.text()).toContain('Features we’re still working on.')
        expect(wrapper.text()).not.toContain('Browser extension')
        expect(api.getBrowserConnections).not.toHaveBeenCalled()
    })

    it('shows the settings, and is still on after a restart', async () => {
        await open()
        await toggle('Experimental').trigger('click')
        await flushPromises()
        expect(toggle('Chrome').exists()).toBe(true)
        wrapper.unmount()
        await open()
        expect(toggle('Experimental').attributes('aria-checked')).toBe('true')
        expect(toggle('Chrome').exists()).toBe(true)
    })

    it('leaves a connected browser connected when turned off', async () => {
        localStorage.setItem('experimentalFeaturesEnabled', 'true')
        await open()
        await toggle('Experimental').trigger('click')
        await flushPromises()
        expect(toggle('Chrome').exists()).toBe(false)
        expect(api.setBrowserConnection).not.toHaveBeenCalled()
    })
})

it.each([true, false])('has the Safari extension only on a Mac (%s)', async (isMac) => {
    localStorage.setItem('experimentalFeaturesEnabled', 'true')
    await open(isMac)
    expect(wrapper.text().includes('Save job listings from Safari')).toBe(isMac)
})
