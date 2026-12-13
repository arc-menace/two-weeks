// A fake window.api for renderer tests. Built from apiChannels/eventChannels,
// so a channel added to the contract shows up here with no edit.
//
//     const api = fakeApi() // call in beforeEach: each call installs a fresh one
//     api.getAllCompanies.mockResolvedValue([buildCompany()])
import { vi, type Mock } from 'vitest'
import {
    apiChannels,
    eventChannels,
    type IpcEvents,
    type TwoWeeksApi,
} from '../../../src/shared/ipcContract'
import type { DeviceSettingsPatch, UserPatch } from '../../../src/models'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { useUserStore } from '../../../src/store/user'
import { patchedDeviceSettings, patchedUser } from '../../../src/shared/settingsPatch'

/** Main's side of `updateUser`: the patch laid over the row the store holds. */
export const savedUserPatch = (patch: UserPatch) =>
    Promise.resolve(patchedUser(useUserStore().loadedUser, patch))

/** As savedUserPatch, for `updateDeviceSettings`. */
export const savedDevicePatch = (patch: DeviceSettingsPatch) =>
    Promise.resolve(patchedDeviceSettings(useDeviceSettingsStore().loadedSettings, patch))

type ApiMethod = keyof typeof apiChannels
type EventMethod = keyof typeof eventChannels

export type FakeApi = {
    [K in ApiMethod | EventMethod]: Mock<TwoWeeksApi[K]>
} & {
    /** Delivers a payload to every listener currently subscribed on the event's method. */
    emit<K extends EventMethod>(method: K, payload: IpcEvents[(typeof eventChannels)[K]]): void
}

type Listener = (payload: never) => void

export function fakeApi(): FakeApi {
    const listeners = new Map<string, Set<Listener>>()
    const api: Record<string, unknown> = {}

    for (const method of Object.keys(apiChannels)) api[method] = vi.fn()

    for (const method of Object.keys(eventChannels)) {
        const subscribed = new Set<Listener>()
        listeners.set(method, subscribed)
        api[method] = vi.fn((listener: Listener) => {
            subscribed.add(listener)
            return () => {
                subscribed.delete(listener)
            }
        })
    }

    api.emit = (method: string, payload: never) => {
        for (const listener of [...(listeners.get(method) ?? [])]) listener(payload)
    }

    // Vue warnings list a component's props, and printing every mock buries the warning itself
    Object.defineProperty(api, Symbol.for('nodejs.util.inspect.custom'), {
        value: () => '[fake window.api]',
    })

    window.api = api as unknown as TwoWeeksApi
    return api as unknown as FakeApi
}
