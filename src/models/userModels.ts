import type { Locale } from '../i18n'
import type { AiEffort } from '../shared/ai'
import type { CalendarTarget } from '../shared/calendar'
import type { AiPromptSettings, AiPromptsPatch } from '../shared/aiPrompts'
import type { SocialNetwork } from '../shared/companyProfile'
import type { ResumeValidationPatch, ResumeValidationSettings } from '../shared/resumeValidation'
import type { ShortcutOverrides, ShortcutsPatch } from '../shared/shortcuts'
import type { DbModel, NewDbModel } from './modelAbstractions'

/** The stretch of time an application goal is measured over. */
export type GoalPeriod = 'day' | 'week' | 'month'

/** Runtime companion to GoalPeriod — the UI iterates it, the mapper validates
 *  against it. Kept beside the type so the two cannot drift. */
export const GOAL_PERIODS = ['day', 'week', 'month'] as const satisfies readonly GoalPeriod[]

/** An explicit override of the OS's light/dark setting. */
export type Theme = 'light' | 'dark'

/** Runtime companion to Theme, same reason as GOAL_PERIODS above. */
export const THEMES = ['light', 'dark'] as const satisfies readonly Theme[]

/** A site on the user's resume header. A blank label reads as the site's host. */
export type ProfileLink = { label: string; url: string }

export interface User extends DbModel {
    firstName: string | null
    lastName: string | null
    email: string | null
    phone: string | null
    location: string | null
    /** Where commutes start. Never on a resume, unlike `location`. */
    homeAddress: string | null
    /** In display order. */
    links: ProfileLink[]
    /** Markdown. The journal's general notes. */
    journalNotes: string | null
    acceptedTosTimeStamp: Date | null
    /** Null until onboarding is finished; the app redirects there until then. */
    onboardingCompletedAt: Date | null
    ghostedAfterDays: number | null

    /** How many applications to send per `applicationGoalPeriod`, or null when
     *  the user does not want a goal. */
    applicationGoalCount: number | null
    applicationGoalPeriod: GoalPeriod

    /** Yearly, in hundredths of `currency`. Null is no target. */
    targetAnnualPay: number | null
    /** ISO 4217. Null means the currency most applications state. */
    currency: string | null

    /** Whether a timeline step with no explicit answer counts as done once its
     *  date has passed. Off means only clicking a step completes it. */
    autoCompleteStatuses: boolean

    /** Closing or leaving an application with unsaved edits saves them without asking. */
    saveEditsWithoutAsking: boolean

    /** Template export includes fonts whose license may not allow sharing them (sc-417). */
    exportLicensedFonts: boolean

    /** Social links company pages leave out. */
    hiddenProfileLinks: SocialNetwork[]

    /** Which resume checks run, and their limits. */
    resumeValidation: ResumeValidationSettings

    /** Where "Add to calendar" sends an event first. */
    calendarTarget: CalendarTarget
    /** URL template for the custom target. Null until the user sets one. */
    calendarCustomLink: string | null
    /** Notes on and replacements for each AI task's prompt. */
    aiPrompts: AiPromptSettings
}

/** The columns `user:update` can write, each whole, as stored. */
export type UserValues = Partial<NewDbModel<User>>

/** What `user:update` writes: only the given columns change, and in a JSON column only the
 *  keys its patch names (sc-729), so a write elsewhere to another one survives. */
export type UserPatch = Omit<UserValues, 'resumeValidation' | 'aiPrompts'> & {
    resumeValidation?: ResumeValidationPatch
    aiPrompts?: AiPromptsPatch
}

/** What belongs to this machine: never synced, since a path, provider or window here
 *  means nothing on another one. */
export interface DeviceSettings extends DbModel {
    telemetryEnabled: boolean
    /** Timed update checks; the user's own check runs either way. */
    updateChecksEnabled: boolean

    /** Off hides every AI affordance rather than disabling it in place. */
    aiFeaturesEnabled: boolean
    /** AI tasks may search the web (company research); off refuses them and hides their UI. */
    aiWebSearchEnabled: boolean
    /** An id from the provider registry in main. */
    aiProvider: string
    /** The provider's model for the imports' AI help; null is its default. */
    aiModel: string | null
    aiEffort: AiEffort
    /** The model "Read with AI" on a listing runs; null is the provider's small model. */
    listingAiModel: string | null
    /** The model company research runs; null is the provider's small model. */
    researchAiModel: string | null
    researchAiEffort: AiEffort
    /** The model the work experience interview runs; null is the provider's default. */
    interviewAiModel: string | null
    interviewAiEffort: AiEffort
    /** The model the resume chat runs; null is the provider's writing model. */
    resumeAiModel: string | null
    resumeAiEffort: AiEffort
    /** The resume chat's edits wait in a diff for the user to accept (sc-291); off, they go straight in. */
    resumeAiReview: boolean
    /** The local model server (sc-121), loopback only; null is Ollama's default url. */
    localAiUrl: string | null
    /** The context Ollama is asked for on every request: one of LOCAL_AI_CONTEXT_SIZES. */
    localAiContextTokens: number
    /** Minutes a local model may stay silent before its turn ends as stalled. */
    localAiStallMinutes: number

    /** Null follows the OS's light/dark setting. */
    theme: Theme | null

    /** The UI language; null, never picked, shows English. */
    language: Locale | null

    /** Null falls back to the newest open search. See the store's activeJobSearchId. */
    activeJobSearchId: string | null

    /** Only the actions the user remapped; the rest use their defaults. */
    keyboardShortcuts: ShortcutOverrides

    /** The primary resume folder, absolute; null is the default folder. Only the
     *  `documents:*Folder` channels change it, never `deviceSettings:update`. */
    resumeFolder: string | null

    /** The other resume folders, absolute, in the order added (sc-372). Changed like `resumeFolder`. */
    otherResumeFolders: string[]
}

/** The columns `deviceSettings:update` can write, as `UserValues`. */
export type DeviceSettingsValues = Partial<
    Omit<NewDbModel<DeviceSettings>, 'resumeFolder' | 'otherResumeFolders'>
>

/** What `deviceSettings:update` writes, as `UserPatch`. */
export type DeviceSettingsPatch = Omit<DeviceSettingsValues, 'keyboardShortcuts'> & {
    keyboardShortcuts?: ShortcutsPatch
}
