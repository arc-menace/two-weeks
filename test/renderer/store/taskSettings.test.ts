// The device store shows each AI task's model and thinking level by the shared rule
// (shared/aiTaskSettings.ts), as model info the pickers can label.
import { describe, expect, it } from 'vitest'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { buildAiProvider, buildDeviceSettings } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

describe('taskModel', () => {
    it('is null with no provider loaded', () => {
        const store = useDeviceSettingsStore()
        store.settings = buildDeviceSettings({ aiModel: 'sonnet' })
        expect(store.taskModel('resume-import')).toBeNull()
    })

    it('gives the saved model’s info, or its tier’s when unset', () => {
        const store = useDeviceSettingsStore()
        store.aiProviders = [buildAiProvider()]
        store.settings = buildDeviceSettings({ listingAiModel: 'sonnet' })
        expect(store.taskModel('listing-parse')).toEqual({
            id: 'sonnet',
            label: 'Sonnet',
            supportsEffort: true,
        })
        expect(store.taskModel('company-research')?.id).toBe('haiku')
    })

    it('is null when the provider lists no models', () => {
        const store = useDeviceSettingsStore()
        store.aiProviders = [buildAiProvider({ models: [] })]
        store.settings = buildDeviceSettings()
        expect(store.taskModel('resume-chat')).toBeNull()
    })
})

describe('taskEffort', () => {
    it('reads the task’s own setting, falling back to its default before the row loads', () => {
        const store = useDeviceSettingsStore()
        expect(store.taskEffort('resume-chat')).toBe('medium')
        store.settings = buildDeviceSettings({ resumeAiEffort: 'max', aiEffort: 'high' })
        expect(store.taskEffort('resume-chat')).toBe('max')
        expect(store.taskEffort('resume-import')).toBe('high')
        expect(store.taskEffort('listing-parse')).toBe('low')
    })
})
