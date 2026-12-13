import { describe, expect, it } from 'vitest'
import type { DeviceSettings, DeviceSettingsPatch, User, UserPatch } from '../../src/models'
import { aiPromptsPatch, EMPTY_PROMPT_SETTING } from '../../src/shared/aiPrompts'
import {
    DEFAULT_VALIDATION_SETTINGS,
    resumeValidationPatch,
} from '../../src/shared/resumeValidation'
import { resetShortcutsPatch, shortcutsPatch } from '../../src/shared/shortcuts'

describe('JSON settings column patches (sc-733)', () => {
    const user: Pick<User, 'resumeValidation' | 'aiPrompts'> = {
        resumeValidation: DEFAULT_VALIDATION_SETTINGS,
        aiPrompts: { 'listing-parse': { notes: 'Mine.', custom: false, parts: {} } },
    }
    const settings: Pick<DeviceSettings, 'keyboardShortcuts'> = {
        keyboardShortcuts: { 'tabs.next': 'Mod+J' },
    }

    it('won’t compile a whole stored column, or a spread of one, where a patch goes', () => {
        // @ts-expect-error the stored resume checks
        void ({ resumeValidation: user.resumeValidation } satisfies UserPatch)
        // @ts-expect-error a spread of them
        void ({ resumeValidation: { ...user.resumeValidation } } satisfies UserPatch)
        // @ts-expect-error the stored AI prompts
        void ({ aiPrompts: user.aiPrompts } satisfies UserPatch)
        // @ts-expect-error a spread of them
        void ({ aiPrompts: { ...user.aiPrompts } } satisfies UserPatch)
        // @ts-expect-error the stored shortcut overrides
        void ({ keyboardShortcuts: settings.keyboardShortcuts } satisfies DeviceSettingsPatch)
        const spread = { ...settings.keyboardShortcuts }
        // @ts-expect-error a spread of them
        void ({ keyboardShortcuts: spread } satisfies DeviceSettingsPatch)
        // @ts-expect-error a patch-shaped literal not made by its builder
        void ({ resumeValidation: { maxPages: 2 } } satisfies UserPatch)
    })

    it('won’t build a resume checks patch from the stored settings', () => {
        // @ts-expect-error the stored resume checks
        resumeValidationPatch(user.resumeValidation)
        // @ts-expect-error a spread of them
        resumeValidationPatch({ ...DEFAULT_VALIDATION_SETTINGS, maxPages: 2 })
        expect(resumeValidationPatch({ maxPages: 2 })).toEqual({ maxPages: 2 })
    })

    it('patches only the AI prompt task and fields that changed', () => {
        const before = user.aiPrompts['listing-parse']!
        const patch = aiPromptsPatch('listing-parse', before, { ...before, custom: true })
        expect(patch).toEqual({ 'listing-parse': { custom: true } })
        expect(aiPromptsPatch('listing-parse', before, { ...before })).toBeNull()
        expect(
            aiPromptsPatch('company-research', EMPTY_PROMPT_SETTING, {
                ...EMPTY_PROMPT_SETTING,
                notes: 'Short.',
            }),
        ).toEqual({ 'company-research': { notes: 'Short.' } })
    })

    it('patches only the shortcuts that changed, or resets the ones named', () => {
        const before = settings.keyboardShortcuts
        expect(shortcutsPatch(before, { 'tabs.close': null })).toEqual({
            set: { 'tabs.close': null },
            reset: ['tabs.next'],
        })
        expect(resetShortcutsPatch(['tabs.next', 'tabs.close'])).toEqual({
            reset: ['tabs.next', 'tabs.close'],
        })
    })
})
