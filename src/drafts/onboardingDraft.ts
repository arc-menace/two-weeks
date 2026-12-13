import { GOAL_PERIODS, type DeviceSettings, type GoalPeriod, type User } from '../models'
import { t } from '../i18n'
import { option } from '../shared/labels'

// The wizard's in-flight answers, plus the checks the page and the steps both
// need — a step shows the message, the page decides whether Next is allowed, and
// neither should be the one to invent the rule.

export interface OnboardingDraft {
    acceptedTos: boolean
    telemetryEnabled: boolean
    /** `yyyy-mm-dd`, the value shape of a native date input. */
    startDate: string
    autoGhost: boolean
    ghostedAfterDays: string | number | null
    /** Off means no goal at all — the count is not saved. */
    hasGoal: boolean
    goalCount: string | number | null
    goalPeriod: GoalPeriod
    aiEnabled: boolean
    /** An installed provider's id; null until one is picked. */
    aiProvider: string | null
}

export const DEFAULT_GHOSTED_AFTER_DAYS = 30

export const DEFAULT_GOAL_COUNT = 10
export const DEFAULT_GOAL_PERIOD: GoalPeriod = 'day'

/** Labelled for the select. Derived from GOAL_PERIODS so a new period cannot be
 *  added to the model without showing up here. */
export const GOAL_PERIOD_OPTIONS = GOAL_PERIODS.map((period) =>
    option(period, `drafts.onboardingDraft.goalPeriods.${period}`),
)

/** Today at local midnight — the latest day a search can have started. */
export function startOfToday() {
    const now = new Date()
    now.setHours(0, 0, 0, 0)
    return now
}

export function todayInput() {
    return toDateInput(startOfToday())
}

/**
 * The one place the start-date rule lives: the step renders the message and the
 * page gates Next on it, so neither gets to disagree about what is valid.
 * A search cannot start in the future — you cannot already be looking on a day
 * that has not happened.
 */
export function startDateError(value: string) {
    const date = parseDateInput(value)
    if (!date) return t('drafts.onboardingDraft.startDateRequired')
    if (date.getTime() > startOfToday().getTime()) {
        return t('drafts.onboardingDraft.startDateInFuture')
    }
    return undefined
}

/** Local calendar date, not UTC — `new Date('2026-09-05')` lands on the 4th
 *  anywhere west of Greenwich, which is the wrong day to show back to the user. */
export function parseDateInput(value: string): Date | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
    if (!match) return null
    const [year, month, day] = match.slice(1).map(Number) as [number, number, number]
    const date = new Date(year, month - 1, day)
    return Number.isNaN(date.getTime()) ? null : date
}

export function toDateInput(date: Date) {
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export type OnboardingUserFields = Pick<
    User,
    'ghostedAfterDays' | 'applicationGoalCount' | 'applicationGoalPeriod'
>

/** What a re-run starts from, so the wizard shows the saved answers rather
 *  than a blank form and never un-accepts terms already accepted. */
export function onboardingDraftOf(
    user: Pick<User, 'acceptedTosTimeStamp'> & OnboardingUserFields,
    device: Pick<DeviceSettings, 'telemetryEnabled' | 'aiFeaturesEnabled' | 'aiProvider'> | null,
    startDate: Date | null,
): OnboardingDraft {
    const draft = emptyDraft()
    return {
        ...draft,
        acceptedTos: user.acceptedTosTimeStamp !== null,
        // Before the terms are accepted the saved value is only the off-until-asked column default.
        telemetryEnabled:
            user.acceptedTosTimeStamp !== null && device
                ? device.telemetryEnabled
                : draft.telemetryEnabled,
        // Null is a switch that was off; its field still offers the default.
        autoGhost: user.ghostedAfterDays !== null,
        ghostedAfterDays: user.ghostedAfterDays ?? DEFAULT_GHOSTED_AFTER_DAYS,
        hasGoal: user.applicationGoalCount !== null,
        goalCount: user.applicationGoalCount ?? DEFAULT_GOAL_COUNT,
        goalPeriod: user.applicationGoalPeriod,
        aiEnabled: device?.aiFeaturesEnabled ?? false,
        aiProvider: device ? device.aiProvider : draft.aiProvider,
        startDate: startDate ? toDateInput(startDate) : draft.startDate,
    }
}

/** The user-record half of Finish. Call only once Next's checks pass: an
 *  unchecked blank field would save 0, and other text NaN. */
export function onboardingFromDraft(draft: OnboardingDraft): OnboardingUserFields {
    return {
        // null is "never auto-ghost", which is what the switch being off means.
        ghostedAfterDays: draft.autoGhost ? Number(draft.ghostedAfterDays) : null,
        // null is "no goal". The period is still saved, so turning the goal back
        // on remembers the unit.
        applicationGoalCount: draft.hasGoal ? Number(draft.goalCount) : null,
        applicationGoalPeriod: draft.goalPeriod,
    }
}

export function emptyDraft(): OnboardingDraft {
    return {
        acceptedTos: false,
        // On by default; the switch sits beside the terms, so the user sees it before anything is sent.
        telemetryEnabled: true,
        startDate: toDateInput(new Date()),
        autoGhost: true,
        ghostedAfterDays: DEFAULT_GHOSTED_AFTER_DAYS,
        hasGoal: true,
        goalCount: DEFAULT_GOAL_COUNT,
        goalPeriod: DEFAULT_GOAL_PERIOD,
        // AI stays off unless the user turns it on, here or later in settings.
        aiEnabled: false,
        aiProvider: null,
    }
}
