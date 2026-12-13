// Which saved model and thinking level each AI task runs, and the provider model it falls
// back to. Main runs a task on it (main/ai/aiTask.ts) and the renderer's pickers show it, so
// a picker can't name a model or level the task won't run. Same import rules as
// ipcContract.ts: no electron, no node, no drizzle.
import type { DeviceSettings } from '../models'
import {
    DEFAULT_AI_EFFORT,
    DEFAULT_RESUME_AI_EFFORT,
    modelOrDefault,
    type AiEffort,
    type AiModelInfo,
    type AiProviderInfo,
} from './ai'
import type { AiPromptTaskId } from './aiPrompts'

/** The provider's own picks a task falls back to. */
export type AiModelTier = 'defaultModel' | 'smallModel' | 'writingModel'

/** The device settings that hold a model, one per task or shared group of tasks. */
export const AI_MODEL_FIELDS = [
    'aiModel',
    'listingAiModel',
    'researchAiModel',
    'interviewAiModel',
    'resumeAiModel',
] as const
/** The device settings that hold a thinking level. */
export const AI_EFFORT_FIELDS = [
    'aiEffort',
    'researchAiEffort',
    'interviewAiEffort',
    'resumeAiEffort',
] as const
type ModelField = (typeof AI_MODEL_FIELDS)[number]
type EffortField = (typeof AI_EFFORT_FIELDS)[number]

/** Every model setting cleared, for a provider change: the old provider's model ids mean
 *  nothing to the new one, so each task falls back to the new provider's default. */
export const CLEARED_AI_MODELS = Object.fromEntries(
    AI_MODEL_FIELDS.map((field) => [field, null]),
) as Record<ModelField, null>

/** Each thinking level setting's column default, for the renderer before it has the row. */
const EFFORT_DEFAULTS: Record<EffortField, AiEffort> = {
    aiEffort: DEFAULT_AI_EFFORT,
    researchAiEffort: DEFAULT_AI_EFFORT,
    interviewAiEffort: DEFAULT_AI_EFFORT,
    resumeAiEffort: DEFAULT_RESUME_AI_EFFORT,
}

export type AiTaskModelSettings = {
    /** The device setting with its model; null or a retired one falls back to `fallback`. */
    model: ModelField | null
    fallback: AiModelTier
    /** The device setting with its thinking level, or the level it always runs at. */
    effort: EffortField | { fixed: AiEffort }
}

/** The imports' model and thinking level. */
const general: AiTaskModelSettings = {
    model: 'aiModel',
    fallback: 'defaultModel',
    effort: 'aiEffort',
}

// Both chats write the user's own words for an application, so they share one pair of settings.
const writing: AiTaskModelSettings = {
    model: 'resumeAiModel',
    fallback: 'writingModel',
    effort: 'resumeAiEffort',
}

// Every kind of interview is the same kind of talk, so they share one pair of settings.
const interview: AiTaskModelSettings = {
    model: 'interviewAiModel',
    fallback: 'defaultModel',
    effort: 'interviewAiEffort',
}

/** A new task gets its line here and in main's TASK_SETTINGS. */
export const AI_TASK_SETTINGS: Record<AiPromptTaskId, AiTaskModelSettings> = {
    // Main runs the renderer's pick instead when it sends one.
    'work-experience-interview': interview,
    'outside-work-interview': interview,
    'education-interview': interview,
    'award-interview': interview,
    'resume-chat': writing,
    'question-chat': writing,
    'resume-import': general,
    // Apart from the writing model that wrote the claims, and small since it only compares (sc-295).
    'claim-check': { model: null, fallback: 'smallModel', effort: { fixed: 'low' } },
    // Not the small model: Haiku thought past the read's timeout on a real listing. Low
    // thinking keeps the default model quick, so there is no setting for one.
    'listing-parse': {
        model: 'listingAiModel',
        fallback: 'defaultModel',
        effort: { fixed: 'low' },
    },
    'company-research': {
        model: 'researchAiModel',
        fallback: 'smallModel',
        effort: 'researchAiEffort',
    },
    'import-mapping': general,
    'import-rewrite': general,
}

/**
 * The model `id` runs on: its saved one if the provider lists it, else the provider's tier
 * model, else its first (modelOrDefault). `device` is null before the renderer has loaded it.
 */
export function taskModelId(
    id: AiPromptTaskId,
    device: DeviceSettings | null,
    models: readonly AiModelInfo[],
    tiers: Pick<AiProviderInfo, AiModelTier>,
): string {
    const settings = AI_TASK_SETTINGS[id]
    const saved: string | null = device && settings.model ? device[settings.model] : null
    return modelOrDefault(models, saved, tiers[settings.fallback])
}

/** The thinking level `id` runs at. `device` is null before the renderer has loaded it. */
export function taskEffort(id: AiPromptTaskId, device: DeviceSettings | null): AiEffort {
    const { effort } = AI_TASK_SETTINGS[id]
    if (typeof effort !== 'string') return effort.fixed
    return device ? device[effort] : EFFORT_DEFAULTS[effort]
}
