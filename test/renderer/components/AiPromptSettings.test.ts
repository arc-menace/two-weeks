// Settings → AI → Prompts (sc-114): notes that save after a pause, an own prompt
// that starts as the app's text, and the notice when the app's text moved on.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AiPromptSettings from '../../../src/components/settings/AiPromptSettings.vue'
import {
    AI_PROMPT_TASKS,
    type AiPromptSettings as Settings,
    type AppPrompts,
} from '../../../src/shared/aiPrompts'
import { useUserStore } from '../../../src/store/user'
import { fakeApi, type FakeApi, savedUserPatch } from '../helpers/api'
import { buildUser } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

const APP = Object.fromEntries(
    AI_PROMPT_TASKS.map((t) => [
        t.id,
        Object.fromEntries(t.parts.map((p) => [p.file, `App ${t.id} ${p.file}`])),
    ]),
) as AppPrompts

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    // Only the save delay; flushPromises runs on setImmediate.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    api = fakeApi()
    api.updateUser.mockImplementation(savedUserPatch)
    api.getAppPrompts.mockResolvedValue(APP)
})

afterEach(() => {
    wrapper.unmount()
    vi.useRealTimers()
})

async function mountSettings(aiPrompts: Settings = {}) {
    useUserStore().user = { ...buildUser(), aiPrompts }
    wrapper = mount(AiPromptSettings)
    await flushPromises()
}

const notes = (id: string) => wrapper.find(`#settings-prompt-notes-${id}`)
const part = (id: string, file: string) => wrapper.find(`[id="settings-prompt-${id}-${file}"]`)
const ownSwitch = (label: string) =>
    wrapper.find(`[role="switch"][aria-label="Use my own prompt for ${label}"]`)
const button = (text: string) => wrapper.findAll('button').filter((b) => b.text() === text)
/** The prompt settings as main stored them. */
const saved = () => useUserStore().loadedUser.aiPrompts
/** What the last save sent. */
const sent = () => api.updateUser.mock.calls.at(-1)![0].aiPrompts!

describe('the list', () => {
    it('has a row per AI task, in order', async () => {
        await mountSettings()
        expect(wrapper.findAll('summary .font-medium').map((s) => s.text())).toEqual(
            AI_PROMPT_TASKS.map((t) => t.label),
        )
    })

    it('says what a task has set beside its name', async () => {
        await mountSettings({
            'listing-parse': { notes: 'x', custom: false, parts: {} },
            'company-research': { notes: 'x', custom: true, parts: {} },
        })
        const status = Object.fromEntries(
            wrapper
                .findAll('li > details > summary')
                .map((s) => [s.find('.font-medium').text(), s.find('.text-xs').text()]),
        )
        expect(status['Read with AI']).toBe('Notes')
        expect(status['Company research']).toBe('Own prompt, notes')
        expect(status['Import from resume']).toBe('')
    })
})

describe('notes', () => {
    it('save half a second after typing stops, for that task only', async () => {
        await mountSettings()
        await notes('listing-parse').setValue('Use null for "competitive".')
        await vi.advanceTimersByTimeAsync(400)
        expect(api.updateUser).not.toHaveBeenCalled()
        await vi.advanceTimersByTimeAsync(100)
        await flushPromises()
        expect(saved()).toEqual({
            'listing-parse': { notes: 'Use null for "competitive".', custom: false, parts: {} },
        })
        // Only what changed, so another field or task saved meanwhile survives (sc-729).
        expect(sent()).toEqual({ 'listing-parse': { notes: 'Use null for "competitive".' } })
    })

    it('save on leaving the page mid-pause', async () => {
        await mountSettings()
        await notes('resume-import').setValue('Keep my wording.')
        wrapper.unmount()
        await flushPromises()
        expect(saved()['resume-import']?.notes).toBe('Keep my wording.')
        wrapper = mount(AiPromptSettings)
    })

    it('of two tasks left mid-pause both survive', async () => {
        await mountSettings()
        await notes('company-research').setValue('Check the 10-K.')
        await notes('listing-parse').setValue('Skip benefits.')
        wrapper.unmount()
        await flushPromises()
        expect(saved()['company-research']?.notes).toBe('Check the 10-K.')
        expect(saved()['listing-parse']?.notes).toBe('Skip benefits.')
        wrapper = mount(AiPromptSettings)
    })

    it('typed while an earlier save is in flight are not replaced by its reply', async () => {
        const replies: (() => void)[] = []
        api.updateUser.mockImplementation(
            (patch) => new Promise((resolve) => replies.push(() => resolve(savedUserPatch(patch)))),
        )
        await mountSettings()
        await notes('listing-parse').setValue('One')
        await vi.advanceTimersByTimeAsync(500)
        await flushPromises()
        await notes('listing-parse').setValue('One two')
        replies.shift()!()
        await flushPromises()
        expect((notes('listing-parse').element as HTMLTextAreaElement).value).toBe('One two')
    })

    it('saved from elsewhere show in the box', async () => {
        await mountSettings()
        useUserStore().user = {
            ...useUserStore().user!,
            aiPrompts: { 'resume-import': { notes: 'From a restore.', custom: false, parts: {} } },
        }
        await flushPromises()
        expect((notes('resume-import').element as HTMLTextAreaElement).value).toBe(
            'From a restore.',
        )
    })

    it('over the limit show the error and are not saved', async () => {
        await mountSettings()
        await notes('listing-parse').setValue('x'.repeat(10_001))
        await vi.advanceTimersByTimeAsync(500)
        await flushPromises()
        expect(api.updateUser).not.toHaveBeenCalled()
        expect(wrapper.text()).toContain('Keep notes to 10,000 characters.')
    })
})

describe('an own prompt', () => {
    it("starts as a copy of the app's text", async () => {
        await mountSettings()
        await ownSwitch('Work experience interview').trigger('click')
        await flushPromises()
        expect(saved()['work-experience-interview']).toEqual({
            notes: '',
            custom: true,
            parts: {
                'system.md': {
                    text: APP['work-experience-interview']['system.md'],
                    base: APP['work-experience-interview']['system.md'],
                },
                'review.md': {
                    text: APP['work-experience-interview']['review.md'],
                    base: APP['work-experience-interview']['review.md'],
                },
            },
        })
        expect(
            (part('work-experience-interview', 'review.md').element as HTMLTextAreaElement).value,
        ).toBe(APP['work-experience-interview']['review.md'])
    })

    it('keeps its text when turned off, and brings it back when turned on', async () => {
        const parts = { 'system.md': { text: 'Mine.', base: APP['listing-parse']['system.md'] } }
        await mountSettings({ 'listing-parse': { notes: '', custom: true, parts } })
        await ownSwitch('Read with AI').trigger('click')
        await flushPromises()
        expect(saved()['listing-parse']).toEqual({ notes: '', custom: false, parts })
        await ownSwitch('Read with AI').trigger('click')
        await flushPromises()
        expect(saved()['listing-parse']).toEqual({ notes: '', custom: true, parts })
        expect((part('listing-parse', 'system.md').element as HTMLTextAreaElement).value).toBe(
            'Mine.',
        )
    })

    it('turned on mid-pause is not undone by the waiting notes save', async () => {
        await mountSettings()
        await notes('listing-parse').setValue('Skip benefits.')
        await ownSwitch('Read with AI').trigger('click')
        await vi.advanceTimersByTimeAsync(500)
        await flushPromises()
        expect(api.updateUser).toHaveBeenCalledTimes(1)
        expect(saved()['listing-parse']).toMatchObject({ notes: 'Skip benefits.', custom: true })
    })

    it('over the limit shows the error under the boxes and is not saved', async () => {
        const base = APP['listing-parse']['system.md']
        await mountSettings({
            'listing-parse': {
                notes: '',
                custom: true,
                parts: { 'system.md': { text: base, base } },
            },
        })
        await part('listing-parse', 'system.md').setValue('x'.repeat(100_001))
        await vi.advanceTimersByTimeAsync(500)
        await flushPromises()
        expect(api.updateUser).not.toHaveBeenCalled()
        const error = part('listing-parse', 'system.md').element.closest('div')!.parentElement!
        expect(error.textContent).toContain('Keep your prompt to 100,000 characters.')
    })

    it('saves edits after a pause', async () => {
        const base = APP['listing-parse']['system.md']
        await mountSettings({
            'listing-parse': {
                notes: '',
                custom: true,
                parts: { 'system.md': { text: base, base } },
            },
        })
        await part('listing-parse', 'system.md').setValue('Read it carefully.')
        await vi.advanceTimersByTimeAsync(500)
        await flushPromises()
        expect(saved()['listing-parse']?.parts['system.md']).toEqual({
            text: 'Read it carefully.',
            base,
        })
    })
})

describe("when the app's prompt changed", () => {
    const stale = (): Settings => ({
        'company-research': {
            notes: '',
            custom: true,
            parts: { 'system.md': { text: 'Mine.', base: 'Old app text.' } },
        },
    })

    it('shows the notice, with a diff from the old app text to the new', async () => {
        await mountSettings(stale())
        expect(wrapper.text()).toContain("The app's prompt changed")
        const removed = wrapper
            .findAll('del')
            .map((d) => d.text())
            .join(' ')
        const added = wrapper
            .findAll('ins')
            .map((d) => d.text())
            .join(' ')
        expect(removed).toContain('Old')
        expect(added).toContain('company-research')
    })

    it('does not show it while the own prompt is off', async () => {
        const settings = stale()
        settings['company-research']!.custom = false
        await mountSettings(settings)
        expect(wrapper.text()).not.toContain("The app's prompt changed")
    })

    it("resets to the app's text", async () => {
        await mountSettings(stale())
        await button('Reset to app prompt')[0].trigger('click')
        await flushPromises()
        const app = APP['company-research']['system.md']
        expect(saved()['company-research']).toEqual({
            notes: '',
            custom: true,
            parts: { 'system.md': { text: app, base: app } },
        })
        expect(wrapper.text()).not.toContain("The app's prompt changed")
    })

    it('keeps mine, moving only the base so the notice goes away', async () => {
        await mountSettings(stale())
        await button('Keep mine')[0].trigger('click')
        await flushPromises()
        expect(saved()['company-research']?.parts['system.md']).toEqual({
            text: 'Mine.',
            base: APP['company-research']['system.md'],
        })
        expect(wrapper.text()).not.toContain("The app's prompt changed")
    })
})
