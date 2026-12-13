// A `user:update` or `deviceSettings:update` patch laid over its row, the same in main
// (inside the write, before the writers check it) and in the stores (to show it at once).
// Same import rules as ipcContract.ts: no electron, no node, no drizzle.
import type { DeviceSettings, DeviceSettingsPatch, User, UserPatch } from '../models'
import { patchAiPromptSettings } from './aiPrompts'
import { patchValidationSettings } from './resumeValidation'
import { patchShortcutOverrides } from './shortcuts'

/** The columns whose patch names keys rather than giving the whole value. */
export const USER_JSON_COLUMNS = [
    'resumeValidation',
    'aiPrompts',
] as const satisfies readonly (keyof UserPatch)[]
export const DEVICE_JSON_COLUMNS = [
    'keyboardShortcuts',
] as const satisfies readonly (keyof DeviceSettingsPatch)[]

/** `user` with `patch` laid over it: whole columns replaced, JSON ones per key (sc-729). */
export function patchedUser(user: User, patch: UserPatch): User {
    const { resumeValidation, aiPrompts, ...columns } = patch
    return {
        ...user,
        ...columns,
        resumeValidation: resumeValidation
            ? patchValidationSettings(user.resumeValidation, resumeValidation)
            : user.resumeValidation,
        aiPrompts: aiPrompts ? patchAiPromptSettings(user.aiPrompts, aiPrompts) : user.aiPrompts,
    }
}

/** As `patchedUser`. */
export function patchedDeviceSettings(
    settings: DeviceSettings,
    patch: DeviceSettingsPatch,
): DeviceSettings {
    const { keyboardShortcuts, ...columns } = patch
    return {
        ...settings,
        ...columns,
        keyboardShortcuts: keyboardShortcuts
            ? patchShortcutOverrides(settings.keyboardShortcuts, keyboardShortcuts)
            : settings.keyboardShortcuts,
    }
}
