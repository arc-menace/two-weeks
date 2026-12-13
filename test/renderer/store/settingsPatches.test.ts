// The user and device settings stores send only what a write changes (sc-537), down to
// the keys of a JSON column (sc-729), and show it at once: no reply or re-read may hide
// a patch still on its way, and a patch never carries another one's change.
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import type { DeviceSettings, DeviceSettingsPatch } from '../../../src/models'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { useUserStore } from '../../../src/store/user'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildDeviceSettings, buildUser } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { patchedDeviceSettings } from '../../../src/shared/settingsPatch'

usePiniaPerTest()

let api: FakeApi
/** Main's row, which each answered patch is laid over. */
let stored: DeviceSettings
/** Answers the oldest unanswered write, or fails it. */
let replies: ((fail?: boolean) => void)[]

beforeEach(() => {
    api = fakeApi()
    stored = buildDeviceSettings({ theme: null, aiFeaturesEnabled: false, keyboardShortcuts: {} })
    useDeviceSettingsStore().settings = stored
    replies = []
    api.updateDeviceSettings.mockImplementation(
        (patch: DeviceSettingsPatch) =>
            new Promise((resolve, reject) =>
                replies.push((fail) => {
                    if (fail) return reject(new Error('db down'))
                    stored = patchedDeviceSettings(stored, patch)
                    resolve(stored)
                }),
            ),
    )
})

const settings = () => useDeviceSettingsStore().loadedSettings

describe('a settings write', () => {
    it('shows at once, before main answers', async () => {
        void useDeviceSettingsStore().updateDeviceSettings({ theme: 'dark' })
        expect(settings().theme).toBe('dark')
        replies.shift()!()
        await flushPromises()
        expect(settings().theme).toBe('dark')
    })

    it('sent while another to the same column is in flight names only its own keys', async () => {
        const store = useDeviceSettingsStore()
        const first = store.setShortcut('applications.add', 'Mod+K')
        const second = store.setShortcut('tabs.next', 'Mod+J')
        expect(settings().keyboardShortcuts).toEqual({
            'applications.add': 'Mod+K',
            'tabs.next': 'Mod+J',
        })
        expect(api.updateDeviceSettings.mock.calls[1][0].keyboardShortcuts).toEqual({
            set: { 'tabs.next': 'Mod+J' },
            reset: [],
        })
        replies.shift()!()
        replies.shift()!()
        await Promise.all([first, second])
        expect(settings().keyboardShortcuts).toEqual({
            'applications.add': 'Mod+K',
            'tabs.next': 'Mod+J',
        })
    })

    it('to a JSON column that fails is not saved by a later one to it', async () => {
        const store = useDeviceSettingsStore()
        const failed = store.setShortcut('applications.add', 'Mod+K')
        void store.setShortcut('tabs.next', 'Mod+J')
        replies.shift()!(true)
        await expect(failed).rejects.toThrow('db down')
        replies.shift()!()
        await flushPromises()
        expect(stored.keyboardShortcuts).toEqual({ 'tabs.next': 'Mod+J' })
        expect(settings().keyboardShortcuts).toEqual({ 'tabs.next': 'Mod+J' })
    })

    it('keeps a key of a JSON column another window saved meanwhile', () => {
        const store = useDeviceSettingsStore()
        void store.setShortcut('tabs.next', 'Mod+J')
        // Another window's write, pushed and re-read.
        store.takeDeviceSettings({ ...stored, keyboardShortcuts: { 'tabs.close': null } })
        expect(settings().keyboardShortcuts).toEqual({ 'tabs.close': null, 'tabs.next': 'Mod+J' })
    })

    it('resets every shortcut with Reset all', () => {
        const store = useDeviceSettingsStore()
        store.settings = { ...stored, keyboardShortcuts: { 'tabs.next': 'Mod+J' } }
        void store.resetShortcuts()
        expect(settings().keyboardShortcuts).toEqual({})
    })

    it('stays on show when an earlier write’s answer lands first', async () => {
        const store = useDeviceSettingsStore()
        void store.updateDeviceSettings({ theme: 'dark' })
        void store.updateDeviceSettings({ aiFeaturesEnabled: true })
        replies.shift()!()
        await flushPromises()
        expect(settings()).toMatchObject({ theme: 'dark', aiFeaturesEnabled: true })
    })

    it('stays on show when a re-read from main lands before its answer', async () => {
        const store = useDeviceSettingsStore()
        void store.updateDeviceSettings({ theme: 'dark' })
        // Another window's write, pushed and re-read.
        store.takeDeviceSettings({ ...stored, aiFeaturesEnabled: true })
        expect(settings()).toMatchObject({ theme: 'dark', aiFeaturesEnabled: true })
        replies.shift()!()
        await flushPromises()
        expect(settings()).toMatchObject({ theme: 'dark' })
    })

    it('that fails drops out, leaving the others on show', async () => {
        const store = useDeviceSettingsStore()
        const failed = store.updateDeviceSettings({ theme: 'dark' })
        void store.updateDeviceSettings({ aiFeaturesEnabled: true })
        replies.shift()!(true)
        await expect(failed).rejects.toThrow('db down')
        expect(settings()).toMatchObject({ theme: null, aiFeaturesEnabled: true })
        replies.shift()!()
        await flushPromises()
        expect(settings()).toMatchObject({ theme: null, aiFeaturesEnabled: true })
    })

    it('of the user shows at once too, and goes back when it fails', async () => {
        const userStore = useUserStore()
        userStore.user = buildUser({ firstName: 'Ann' })
        let fail!: (err: Error) => void
        api.updateUser.mockImplementation(() => new Promise((_resolve, reject) => (fail = reject)))
        const write = userStore.updateUser({ firstName: 'Anna' })
        expect(userStore.loadedUser.firstName).toBe('Anna')
        fail(new Error('db down'))
        await expect(write).rejects.toThrow('db down')
        expect(userStore.loadedUser.firstName).toBe('Ann')
    })
})
