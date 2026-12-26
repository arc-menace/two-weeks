// The rules every task's model and thinking level follow, the same for main running it
// and the renderer's pickers showing it.
import { describe, expect, it } from 'vitest'
import type { DeviceSettings } from '../../src/models'
import { AI_PROMPT_TASKS } from '../../src/shared/aiPrompts'
import { AI_TASK_SETTINGS, taskEffort, taskModelId } from '../../src/shared/aiTaskSettings'

// Built here, since test/shared runs in the node project, which can't import the renderer's builders.
function buildDeviceSettings(overrides: Partial<DeviceSettings> = {}): DeviceSettings {
    return {
        id: 'device',
        objectCreated: new Date(),
        objectUpdated: null,
        telemetryEnabled: false,
        updateChecksEnabled: true,
        aiFeaturesEnabled: true,
        aiWebSearchEnabled: false,
        aiProvider: 'claude',
        aiModel: null,
        aiEffort: 'low',
        listingAiModel: null,
        researchAiModel: null,
        researchAiEffort: 'low',
        interviewAiModel: null,
        interviewAiEffort: 'low',
        resumeAiModel: null,
        resumeAiEffort: 'medium',
        resumeAiReview: true,
        localAiUrl: null,
        localAiContextTokens: 32_768,
        localAiStallMinutes: 3,
        theme: null,
        language: null,
        activeJobSearchId: null,
        keyboardShortcuts: {},
        resumeFolder: null,
        otherResumeFolders: [],
        ...overrides,
    }
}

const TASKS = AI_PROMPT_TASKS.map((t) => t.id)
const TIERS = {
    defaultModel: 'tier-default',
    smallModel: 'tier-small',
    writingModel: 'tier-writing',
}
const MODELS = ['saved', ...Object.values(TIERS)].map((id) => ({
    id,
    label: id,
    supportsEffort: true,
}))

/** Every model setting holding `model`, so whichever one a task reads has it. */
const savedAll = (model: string | null) =>
    buildDeviceSettings({
        aiModel: model,
        listingAiModel: model,
        researchAiModel: model,
        interviewAiModel: model,
        resumeAiModel: model,
    })

describe('taskModelId', () => {
    it.each(TASKS)('%s runs its saved model when the provider lists it', (id) => {
        const { model, fallback } = AI_TASK_SETTINGS[id]
        expect(taskModelId(id, savedAll('saved'), MODELS, TIERS)).toBe(
            model ? 'saved' : TIERS[fallback],
        )
    })

    it.each(TASKS)('%s falls back to its tier for an unset or retired model', (id) => {
        const tier = TIERS[AI_TASK_SETTINGS[id].fallback]
        expect(taskModelId(id, savedAll(null), MODELS, TIERS)).toBe(tier)
        expect(taskModelId(id, savedAll('retired'), MODELS, TIERS)).toBe(tier)
        expect(taskModelId(id, null, MODELS, TIERS)).toBe(tier)
    })

    it.each(TASKS)("%s takes the provider's first model when its tier isn't listed", (id) => {
        expect(taskModelId(id, savedAll(null), MODELS.slice(0, 1), TIERS)).toBe('saved')
    })

    it('reads only its own setting', () => {
        const device = buildDeviceSettings({ listingAiModel: 'saved' })
        expect(taskModelId('listing-parse', device, MODELS, TIERS)).toBe('saved')
        expect(taskModelId('company-research', device, MODELS, TIERS)).toBe('tier-small')
    })

    it('keeps the interview apart from the imports', () => {
        const device = buildDeviceSettings({ aiModel: 'saved', aiEffort: 'max' })
        expect(taskModelId('resume-import', device, MODELS, TIERS)).toBe('saved')
        expect(taskModelId('work-experience-interview', device, MODELS, TIERS)).toBe(
            TIERS.defaultModel,
        )
        expect(taskEffort('work-experience-interview', device)).toBe('low')
    })
})

describe('taskEffort', () => {
    it.each(TASKS)('%s runs at its saved thinking level, or its fixed one', (id) => {
        const { effort } = AI_TASK_SETTINGS[id]
        const device = buildDeviceSettings({
            aiEffort: 'max',
            researchAiEffort: 'max',
            interviewAiEffort: 'max',
            resumeAiEffort: 'max',
        })
        expect(taskEffort(id, device)).toBe(typeof effort === 'string' ? 'max' : effort.fixed)
    })

    it.each(TASKS)('%s runs at its setting’s default before the row is loaded', (id) => {
        const { effort } = AI_TASK_SETTINGS[id]
        expect(taskEffort(id, null)).toBe(
            typeof effort === 'string' ? buildDeviceSettings()[effort] : effort.fixed,
        )
    })
})
