// The AI tasks whose prompts the user can add notes to or replace (sc-114), their
// saved choices, and how a task's system prompt is put together. Same import
// rules as ipcContract.ts: no electron, no node, no drizzle.
//
// The prompts stay English (docs/i18n.md); only the labels Settings shows are the app's.
import { t } from '../i18n'
import { asColumnPatch, type ColumnPatch } from './columnPatch'
import type { InterviewKind } from './ai'

/**
 * One entry per AI task, in the order Settings lists them. `parts` are the
 * instruction files under `prompts/<folder>/` a custom prompt replaces; `format`
 * is the reply contract main parses, never replaceable. `writingRules` adds
 * prompts/shared/writing-rules.md, for tasks that write their own text (sc-231).
 */
export const AI_PROMPT_TASKS = [
    {
        id: 'work-experience-interview',
        get label() {
            return t('shared.aiPrompts.tasks.workExperienceInterview.label')
        },
        get description() {
            return t('shared.aiPrompts.tasks.workExperienceInterview.description')
        },
        folder: 'work-experience-interview',
        parts: [
            {
                file: 'system.md',
                get label() {
                    return t('shared.aiPrompts.parts.instructions')
                },
            },
            {
                file: 'review.md',
                get label() {
                    return t('shared.aiPrompts.parts.reviewingSavedJob')
                },
            },
        ],
        format: 'update-format.md',
        writingRules: true,
    },
    {
        id: 'outside-work-interview',
        get label() {
            return t('shared.aiPrompts.tasks.outsideWorkInterview.label')
        },
        get description() {
            return t('shared.aiPrompts.tasks.outsideWorkInterview.description')
        },
        folder: 'outside-work-interview',
        parts: [
            {
                file: 'system.md',
                get label() {
                    return t('shared.aiPrompts.parts.instructions')
                },
            },
        ],
        format: 'update-format.md',
        writingRules: true,
    },
    {
        id: 'education-interview',
        get label() {
            return t('shared.aiPrompts.tasks.educationInterview.label')
        },
        get description() {
            return t('shared.aiPrompts.tasks.educationInterview.description')
        },
        folder: 'education-interview',
        parts: [
            {
                file: 'system.md',
                get label() {
                    return t('shared.aiPrompts.parts.instructions')
                },
            },
        ],
        format: 'update-format.md',
        writingRules: true,
    },
    {
        id: 'award-interview',
        get label() {
            return t('shared.aiPrompts.tasks.awardInterview.label')
        },
        get description() {
            return t('shared.aiPrompts.tasks.awardInterview.description')
        },
        folder: 'award-interview',
        parts: [
            {
                file: 'system.md',
                get label() {
                    return t('shared.aiPrompts.parts.instructions')
                },
            },
        ],
        format: 'update-format.md',
        writingRules: true,
    },
    {
        id: 'resume-chat',
        get label() {
            return t('shared.aiPrompts.tasks.resumeChat.label')
        },
        get description() {
            return t('shared.aiPrompts.tasks.resumeChat.description')
        },
        folder: 'resume-chat',
        parts: [
            {
                file: 'system.md',
                get label() {
                    return t('shared.aiPrompts.parts.instructions')
                },
            },
        ],
        format: 'edit-format.md',
        writingRules: true,
    },
    {
        id: 'question-chat',
        get label() {
            return t('shared.aiPrompts.tasks.questionChat.label')
        },
        get description() {
            return t('shared.aiPrompts.tasks.questionChat.description')
        },
        folder: 'question-chat',
        parts: [
            {
                file: 'system.md',
                get label() {
                    return t('shared.aiPrompts.parts.instructions')
                },
            },
        ],
        format: 'answer-format.md',
        writingRules: true,
    },
    {
        id: 'resume-import',
        get label() {
            return t('shared.aiPrompts.tasks.resumeImport.label')
        },
        get description() {
            return t('shared.aiPrompts.tasks.resumeImport.description')
        },
        folder: 'resume-import',
        parts: [
            {
                file: 'system.md',
                get label() {
                    return t('shared.aiPrompts.parts.instructions')
                },
            },
        ],
        format: 'result-format.md',
        writingRules: true,
    },
    {
        id: 'claim-check',
        get label() {
            return t('shared.aiPrompts.tasks.claimCheck.label')
        },
        get description() {
            return t('shared.aiPrompts.tasks.claimCheck.description')
        },
        folder: 'claim-check',
        parts: [
            {
                file: 'system.md',
                get label() {
                    return t('shared.aiPrompts.parts.instructions')
                },
            },
        ],
        format: 'result-format.md',
        writingRules: true,
    },
    {
        id: 'listing-parse',
        get label() {
            return t('shared.aiPrompts.tasks.listingParse.label')
        },
        get description() {
            return t('shared.aiPrompts.tasks.listingParse.description')
        },
        folder: 'listing-parse',
        parts: [
            {
                file: 'system.md',
                get label() {
                    return t('shared.aiPrompts.parts.instructions')
                },
            },
        ],
        format: 'result-format.md',
        writingRules: false,
    },
    {
        id: 'company-research',
        get label() {
            return t('shared.aiPrompts.tasks.companyResearch.label')
        },
        get description() {
            return t('shared.aiPrompts.tasks.companyResearch.description')
        },
        folder: 'company-research',
        parts: [
            {
                file: 'system.md',
                get label() {
                    return t('shared.aiPrompts.parts.instructions')
                },
            },
        ],
        format: 'result-format.md',
        writingRules: true,
    },
    {
        id: 'import-mapping',
        get label() {
            return t('shared.aiPrompts.tasks.importMapping.label')
        },
        get description() {
            return t('shared.aiPrompts.tasks.importMapping.description')
        },
        folder: 'application-import',
        parts: [
            {
                file: 'mapping-system.md',
                get label() {
                    return t('shared.aiPrompts.parts.instructions')
                },
            },
        ],
        format: 'mapping-format.md',
        writingRules: false,
    },
    {
        id: 'import-rewrite',
        get label() {
            return t('shared.aiPrompts.tasks.importRewrite.label')
        },
        get description() {
            return t('shared.aiPrompts.tasks.importRewrite.description')
        },
        folder: 'application-import',
        parts: [
            {
                file: 'rewrite-system.md',
                get label() {
                    return t('shared.aiPrompts.parts.instructions')
                },
            },
        ],
        format: 'rewrite-format.md',
        writingRules: false,
    },
] as const satisfies readonly {
    id: string
    label: string
    description: string
    folder: string
    parts: readonly { file: string; label: string }[]
    format: string
    writingRules: boolean
}[]

export type AiPromptTask = (typeof AI_PROMPT_TASKS)[number]
export type AiPromptTaskId = AiPromptTask['id']

/** The task each kind of interview runs as; they share the interview's model and thinking level. */
export const INTERVIEW_TASKS = {
    job: 'work-experience-interview',
    outsideWork: 'outside-work-interview',
    education: 'education-interview',
    award: 'award-interview',
} as const satisfies Record<InterviewKind, AiPromptTaskId>

export const aiPromptTask = (id: AiPromptTaskId): AiPromptTask =>
    AI_PROMPT_TASKS.find((t) => t.id === id)!

/** Fixed, so a model reads the notes as the user's and the app's prompt never has to name them. */
export const NOTES_HEADING = '## Notes from the user'

export const MAX_PROMPT_NOTES = 10_000
/** Larger than any app prompt by far; a guard against pasting something huge. */
export const MAX_CUSTOM_PROMPT = 100_000

/** A part of the user's own prompt, and the app's text it was copied from. */
export type CustomPromptPart = {
    text: string
    /** The app's text when this copy was taken or last accepted; a different app text now flags it. */
    base: string
}

export type AiPromptSetting = {
    notes: string
    /** "Use my own prompt" is on. Off keeps `parts`, so turning it back on restores them. */
    custom: boolean
    /** By file name. A part missing here uses the app's text. */
    parts: Record<string, CustomPromptPart>
}

/** Only tasks the user changed have an entry. */
export type AiPromptSettings = Partial<Record<AiPromptTaskId, AiPromptSetting>>

/** The app's own instruction texts, by task and then file name. */
export type AppPrompts = Record<AiPromptTaskId, Record<string, string>>

export const EMPTY_PROMPT_SETTING: AiPromptSetting = { notes: '', custom: false, parts: {} }

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

function normalizePart(value: unknown): CustomPromptPart | null {
    if (!isRecord(value)) return null
    const { text, base } = value
    if (typeof text !== 'string' || typeof base !== 'string') return null
    if (text.length > MAX_CUSTOM_PROMPT || base.length > MAX_CUSTOM_PROMPT) return null
    return { text, base }
}

function normalizeSetting(task: AiPromptTask, value: unknown): AiPromptSetting | null {
    if (!isRecord(value)) return null
    const { notes = '', custom = false, parts = {} } = value
    if (typeof notes !== 'string' || notes.length > MAX_PROMPT_NOTES) return null
    if (typeof custom !== 'boolean' || !isRecord(parts)) return null
    const kept: Record<string, CustomPromptPart> = {}
    for (const { file } of task.parts) {
        if (parts[file] === undefined) continue
        const part = normalizePart(parts[file])
        if (!part) return null
        kept[file] = part
    }
    return { notes, custom, parts: kept }
}

const isDefault = (setting: AiPromptSetting) =>
    !setting.notes.trim() && !setting.custom && !Object.keys(setting.parts).length

/**
 * Unknown tasks and files are dropped, as is a task left at its defaults. Null
 * when `value` or an entry is the wrong shape or too long.
 */
export function normalizeAiPromptSettings(value: unknown): AiPromptSettings | null {
    if (!isRecord(value)) return null
    const settings: AiPromptSettings = {}
    for (const task of AI_PROMPT_TASKS) {
        if (value[task.id] === undefined) continue
        const setting = normalizeSetting(task, value[task.id])
        if (!setting) return null
        if (!isDefault(setting)) settings[task.id] = setting
    }
    return settings
}

/**
 * For reading what is stored: a task whose entry is the wrong shape or too long
 * is dropped alone, so one bad entry never costs the others theirs.
 */
export function readAiPromptSettings(value: unknown): AiPromptSettings {
    if (!isRecord(value)) return {}
    const settings: AiPromptSettings = {}
    for (const task of AI_PROMPT_TASKS) {
        const setting = normalizeSetting(task, value[task.id])
        if (setting && !isDefault(setting)) settings[task.id] = setting
    }
    return settings
}

/** What a write changes in one task's setting: only the fields and parts it names. */
export type AiPromptSettingChange = {
    notes?: string
    custom?: boolean
    parts?: Record<string, CustomPromptPart>
}

/** What a write changes in the AI prompts: only the tasks it names, as `AiPromptSettingChange` (sc-729). */
export type AiPromptsChange = Partial<Record<AiPromptTaskId, AiPromptSettingChange>>

export type AiPromptsPatch = ColumnPatch<AiPromptsChange>

/**
 * `settings` with `patch` laid over it, unchecked: main's writer normalizes the
 * result, dropping a task left at its defaults.
 */
export function patchAiPromptSettings(
    settings: AiPromptSettings,
    patch: AiPromptsChange,
): AiPromptSettings {
    const next: Record<string, unknown> = { ...settings }
    for (const [id, change] of Object.entries(patch)) {
        const setting = settings[id as AiPromptTaskId] ?? EMPTY_PROMPT_SETTING
        // One that isn't an object stays as sent, for the writer to refuse.
        next[id] = isRecord(change)
            ? { ...setting, ...change, parts: { ...setting.parts, ...change.parts } }
            : change
    }
    return next
}

/** The fields and parts that differ from `before` to `after`; a part `after` lacks is left as it is. */
export function aiPromptSettingChange(
    before: AiPromptSetting,
    after: AiPromptSetting,
): AiPromptSettingChange {
    const patch: AiPromptSettingChange = {}
    if (after.notes !== before.notes) patch.notes = after.notes
    if (after.custom !== before.custom) patch.custom = after.custom
    const parts = Object.entries(after.parts).filter(
        ([file, part]) =>
            before.parts[file]?.text !== part.text || before.parts[file]?.base !== part.base,
    )
    if (parts.length) patch.parts = Object.fromEntries(parts)
    return patch
}

/** The patch that turns task `id`'s setting from `before` into `after`; null when nothing changed. */
export function aiPromptsPatch(
    id: AiPromptTaskId,
    before: AiPromptSetting,
    after: AiPromptSetting,
): AiPromptsPatch | null {
    const patch = aiPromptSettingChange(before, after)
    return Object.keys(patch).length ? asColumnPatch({ [id]: patch }) : null
}

/** The text a part runs with: the user's copy while "Use my own prompt" is on. */
export function partText(
    setting: AiPromptSetting | undefined,
    file: string,
    appText: string,
): string {
    const own = setting?.custom ? setting.parts[file] : undefined
    return own ? own.text : appText
}

/**
 * Instructions (the app's or the user's), the writing rules, the notes under
 * their heading, the resume guide's sections, the tagged-input rule, the reply
 * format, then the canary line, so nothing the user writes can come after the
 * contract, the notes can still relax a writing rule, and none can relax the
 * input rule. `parts` are the files this session uses, in order, with the app's text.
 */
export function assembleSystemPrompt(
    parts: readonly { file: string; text: string }[],
    format: string,
    setting: AiPromptSetting | undefined,
    shared: { rules?: string; guide?: string; input?: string; canary?: string } = {},
): string {
    const notes = setting?.notes.trim()
    return [
        ...parts.map((p) => partText(setting, p.file, p.text).trim()),
        shared.rules?.trim() ?? '',
        notes ? `${NOTES_HEADING}\n\n${notes}` : '',
        shared.guide?.trim() ?? '',
        shared.input?.trim() ?? '',
        format.trim(),
        shared.canary?.trim() ?? '',
    ]
        .filter(Boolean)
        .join('\n\n')
}

/** Files of the user's own prompt whose app text changed since they copied it. */
export function changedAppParts(
    setting: AiPromptSetting | undefined,
    app: Record<string, string>,
): string[] {
    if (!setting?.custom) return []
    return Object.entries(setting.parts)
        .filter(([file, part]) => app[file] !== undefined && part.base !== app[file])
        .map(([file]) => file)
}
