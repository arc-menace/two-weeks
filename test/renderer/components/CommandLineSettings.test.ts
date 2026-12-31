// Settings > "Command line": the switch, the short name, and what each kind of install shows instead.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import CommandLineSettings from '../../../src/components/settings/CommandLineSettings.vue'
import type { CommandLineState } from '../../../src/shared/commandLine'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildDeviceSettings } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

type Switch = Extract<CommandLineState, { kind: 'switch' }>
const state = (over: Partial<Switch> = {}): Switch => ({
    kind: 'switch',
    on: true,
    shortName: 'tw',
    shortNameTakenBy: null,
    shortNameLinked: true,
    needsAdmin: false,
    ...over,
})

usePiniaPerTest()

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
})
afterEach(() => wrapper.unmount())

async function open(first: CommandLineState) {
    api.getCommandLine.mockResolvedValue(first)
    wrapper = mount(CommandLineSettings)
    await flushPromises()
}

const toggle = () => wrapper.find('[role="switch"]')
const input = () => wrapper.find<HTMLInputElement>('#command-short-name')

describe('the switch', () => {
    it('turns the command on, then says a new terminal is needed', async () => {
        await open(state({ on: false }))
        expect(input().exists()).toBe(false)
        api.setCommandLine.mockResolvedValue(state())
        await toggle().trigger('click')
        await flushPromises()
        expect(api.setCommandLine).toHaveBeenCalledExactlyOnceWith({ on: true, shortName: 'tw' })
        expect(toggle().attributes('aria-checked')).toBe('true')
        expect(wrapper.find('[role="status"]').text()).toBe('Open a new terminal to use it.')
    })

    it('stays off with no message when the password prompt is cancelled', async () => {
        await open(state({ on: false, needsAdmin: true }))
        expect(wrapper.text()).toContain('Changing this asks for your Mac password.')
        api.setCommandLine.mockResolvedValue(state({ on: false, needsAdmin: true }))
        await toggle().trigger('click')
        await flushPromises()
        expect(toggle().attributes('aria-checked')).toBe('false')
        expect(wrapper.find('[role="status"]').exists()).toBe(false)
    })
})

describe('the hint', () => {
    it.each([
        [true, 'Lets you, or an AI agent, work with your job search'],
        [false, 'Lets you work with your job search'],
    ])('with AI features %s', async (aiFeaturesEnabled, text) => {
        useDeviceSettingsStore().settings = buildDeviceSettings({ aiFeaturesEnabled })
        await open(state())
        expect(wrapper.text()).toContain(text)
    })
})

describe('the short name', () => {
    it('saves a new name when the field is left, and an empty one as none', async () => {
        await open(state())
        api.setCommandLine.mockImplementation((change) => Promise.resolve(state(change)))
        await input().setValue(' jobs ')
        await input().trigger('change')
        await flushPromises()
        expect(input().element.value).toBe('jobs')
        await input().setValue('')
        await input().trigger('change')
        await flushPromises()
        expect(api.setCommandLine.mock.calls).toEqual([
            [{ on: true, shortName: 'jobs' }],
            [{ on: true, shortName: null }],
        ])
    })

    it('keeps a refused name in the field under the reason', async () => {
        await open(state())
        api.setCommandLine.mockRejectedValue(new Error('“jobs” already runs /bin/jobs.'))
        await input().setValue('jobs')
        await input().trigger('change')
        await flushPromises()
        expect(wrapper.find('[role="alert"]').text()).toBe('“jobs” already runs /bin/jobs.')
        expect(input().element.value).toBe('jobs')
    })

    it('saves the name and then the switch, when leaving the field clicks it', async () => {
        await open(state())
        api.setCommandLine.mockImplementation((change) => Promise.resolve(state(change)))
        await input().setValue('jobs')
        void input().trigger('change')
        void toggle().trigger('click')
        await flushPromises()
        expect(api.setCommandLine.mock.calls).toEqual([
            [{ on: true, shortName: 'jobs' }],
            [{ on: false, shortName: 'jobs' }],
        ])
    })

    /** Without the `change` that setValue() adds, which a browser sends only on Enter or leaving. */
    async function type(name: string) {
        input().element.value = name
        await input().trigger('input')
    }

    // A browser sends `change` for the same Enter
    async function pressEnter() {
        const field = input().element
        field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
        // Not trigger(), which skips a disabled field, as a save makes it. A browser doesn't
        await nextTick()
        field.dispatchEvent(new Event('change', { bubbles: true }))
        await flushPromises()
    }

    it('asks once for each Enter when the name is refused', async () => {
        await open(state())
        api.setCommandLine.mockRejectedValue(new Error('“jobs” already runs /bin/jobs.'))
        await type('jobs')
        await pressEnter()
        expect(api.setCommandLine).toHaveBeenCalledTimes(1)
        await pressEnter()
        expect(api.setCommandLine).toHaveBeenCalledTimes(2)
    })

    it('asks once when Enter leads to a cancelled password prompt', async () => {
        await open(state({ needsAdmin: true }))
        api.setCommandLine.mockResolvedValue(state({ needsAdmin: true }))
        await type('jobs')
        await pressEnter()
        expect(api.setCommandLine).toHaveBeenCalledTimes(1)
        expect(input().element.value).toBe('tw')
    })

    it("says when the saved name isn't linked, and links it on Enter", async () => {
        await open(state({ shortNameLinked: false }))
        expect(wrapper.text()).toContain("“tw” doesn't run two-weeks yet.")
        api.setCommandLine.mockResolvedValue(state())
        await pressEnter()
        expect(api.setCommandLine).toHaveBeenCalledExactlyOnceWith({ on: true, shortName: 'tw' })
        expect(wrapper.text()).not.toContain("doesn't run two-weeks yet.")
    })

    it('names the program that already has it', async () => {
        await open(state({ shortNameTakenBy: '/opt/tw' }))
        expect(wrapper.text()).toContain('“tw” already runs /opt/tw, so it was left alone.')
    })
})

describe('without a switch', () => {
    it.each<CommandLineState>([
        { kind: 'unsupported' },
        { kind: 'package', shortName: 'tw' },
        { kind: 'package', shortName: null },
    ])('has nothing to change for %j', async (kind) => {
        await open(kind)
        expect(wrapper.emitted('nothingToChange')).toHaveLength(1)
        expect(wrapper.text()).toBe('')
    })

    it('says how to get one when the Mac app is outside Applications', async () => {
        await open({ kind: 'moveToApplications' })
        expect(wrapper.text()).toContain('Move two weeks to your Applications folder')
        expect(toggle().exists()).toBe(false)
        expect(wrapper.emitted('nothingToChange')).toBeUndefined()
    })

    it('stays with the reason when the read fails', async () => {
        api.getCommandLine.mockRejectedValue(new Error('No luck.'))
        wrapper = mount(CommandLineSettings)
        await flushPromises()
        expect(wrapper.find('[role="alert"]').text()).toBe('No luck.')
        expect(wrapper.emitted('nothingToChange')).toBeUndefined()
    })
})
