import { getDb, writeTransaction } from '../../db'
import * as schema from '../../db/schema'
import { eq } from 'drizzle-orm'
import { mapDeviceSettings, mapUser } from '../../db/mappers'
import {
    GOAL_PERIODS,
    THEMES,
    type DeviceSettings,
    type DeviceSettingsPatch,
    type DeviceSettingsValues,
    type User,
    type UserPatch,
    type UserValues,
} from '../../models'
import {
    AppError,
    assertLive,
    emailOrNull,
    hiddenNetworksJson,
    notFound,
    optionalText,
    problemError,
    profileLinksJson,
    shortcutsJson,
    validationSettingsJson,
    aiPromptSettingsJson,
} from './shared'
import {
    insertDefaultStatusOptions,
    rewordDefaultStatusOptions,
} from './applicationStatusOptionHandler'
import { DEFAULT_STATUS_OPTIONS } from '../../shared/applicationStatus'
import { DEFAULT_LOCALE, isLocale, setLanguage } from '../../i18n'
import { isAiEffort } from '../../shared/ai'
import { AI_EFFORT_FIELDS, AI_MODEL_FIELDS } from '../../shared/aiTaskSettings'
import { aiProviderById, checkModel, isAiProviderId } from '../ai/providers'
import {
    MAX_GHOSTED_AFTER_DAYS,
    MAX_GOAL_COUNT,
    isValidGhostDays,
    isValidGoalCount,
    isValidTargetAnnualPay,
} from '../../shared/userSettings'
import { isValidCurrency } from '../../shared/compensation'
import { customLinkProblem, isCalendarTarget } from '../../shared/calendar'
import { nowIso } from '../../db/clock'
import { noteActive } from '../telemetry/activeMonth'
import { readForUsage, setTelemetryConsent, track } from '../telemetry/telemetry'
import {
    bucket,
    GHOSTING_RANGE,
    GOAL_RANGE,
    usageProvider,
    type UsageProps,
} from '../telemetry/events'
import { isPlainObject } from '../../shared/sameValue'
import {
    DEFAULT_LOCAL_AI_URL,
    MAX_LOCAL_AI_CONTEXT_K,
    MAX_LOCAL_AI_STALL_MINUTES,
    MIN_LOCAL_AI_CONTEXT_K,
    MIN_LOCAL_AI_STALL_MINUTES,
    isLoopbackUrl,
    isLocalAiContextSize,
    isLocalAiStallMinutes,
} from '../../shared/localAi'
import {
    DEVICE_JSON_COLUMNS,
    USER_JSON_COLUMNS,
    patchedDeviceSettings,
    patchedUser,
} from '../../shared/settingsPatch'

type AiChoice = Pick<
    DeviceSettings,
    | 'aiProvider'
    | 'aiModel'
    | 'listingAiModel'
    | 'researchAiModel'
    | 'interviewAiModel'
    | 'resumeAiModel'
>

/**
 * Checks the patch's provider and thinking levels, and returns its models checked against
 * the provider the row ends up with. A stored value that hasn't changed passes, so a model
 * the provider has since dropped doesn't block every other settings change; features
 * fall back to the default.
 */
async function aiChoiceOf(patch: DeviceSettingsValues, current: AiChoice) {
    const changed = (key: keyof AiChoice) => patch[key] !== undefined && patch[key] !== current[key]
    const providerId = patch.aiProvider ?? current.aiProvider
    if (changed('aiProvider') && !isAiProviderId(providerId)) {
        throw new AppError('errors.data.userHandler.unknownAiProvider')
    }
    if (AI_EFFORT_FIELDS.some((key) => patch[key] !== undefined && !isAiEffort(patch[key]))) {
        throw new AppError('errors.data.userHandler.unknownThinkingLevel')
    }
    const provider = isAiProviderId(providerId) ? aiProviderById(providerId) : null
    const models: Partial<Pick<DeviceSettings, (typeof AI_MODEL_FIELDS)[number]>> = {}
    for (const key of AI_MODEL_FIELDS) {
        const model = patch[key]
        if (model === undefined) continue
        if (model === null || !changed(key)) {
            models[key] = model
            continue
        }
        if (!provider) throw new AppError('errors.data.userHandler.unknownModel')
        models[key] = await checkModel(provider, model)
    }
    return models
}

/** How each column a patch can set is checked and stored. */
type Writers<P, Row> = {
    [K in keyof Required<P>]: (value: Exclude<P[K], undefined>) => Row[K & keyof Row]
}

/** The columns `patch` gives, each through its writer; one left out keeps its value (sc-537). */
function columnsOf<P extends object, Row>(patch: P, writers: Writers<P, Row>): Partial<Row> {
    const columns: Record<string, unknown> = {}
    for (const [key, write] of Object.entries(writers) as [
        keyof P & string,
        (v: unknown) => unknown,
    ][]) {
        if (patch[key] !== undefined) columns[key] = write(patch[key])
    }
    return columns as Partial<Row>
}

/**
 * The columns `patch` gives, each whole as it will be stored: a JSON column's patch is laid
 * over the row's value, inside the write, so a write to another of its keys survives and the
 * writer checks the merged value (sc-729). One that isn't an object stays as sent, to be refused.
 */
function valuesOf<Row extends object, P extends object>(
    row: Row,
    patch: P,
    apply: (row: Row, patch: P) => Row,
    json: readonly string[],
): Partial<Row> {
    const entries = Object.entries(patch)
    const sound = Object.fromEntries(
        entries.filter(([key, value]) => !json.includes(key) || isPlainObject(value)),
    )
    const next = apply(row, sound as P) as Record<string, unknown>
    return Object.fromEntries(
        entries.map(([key, value]) => [key, key in sound ? next[key] : value]),
    ) as Partial<Row>
}

type SettingEvent = UsageProps<'setting changed'>
/** A tracked setting: its column, and its value as sent. */
type TrackedSetting<Row> = {
    setting: SettingEvent['setting']
    column: keyof Row
    value: (row: Row) => SettingEvent['value']
}
const onOff = (on: boolean) => (on ? 'on' : 'off')
/** The language the app shows, which is English until one is picked. */
const shownLanguage = (d: DeviceSettings) => d.language ?? DEFAULT_LOCALE

const DEVICE_SETTINGS: TrackedSetting<DeviceSettings>[] = [
    {
        setting: 'ai-features',
        column: 'aiFeaturesEnabled',
        value: (d) => onOff(d.aiFeaturesEnabled),
    },
    { setting: 'ai-provider', column: 'aiProvider', value: (d) => usageProvider(d.aiProvider) },
    { setting: 'theme', column: 'theme', value: (d) => d.theme ?? 'system' },
    { setting: 'language', column: 'language', value: shownLanguage },
    {
        setting: 'auto-update',
        column: 'updateChecksEnabled',
        value: (d) => onOff(d.updateChecksEnabled),
    },
]

const USER_SETTINGS: TrackedSetting<User>[] = [
    {
        setting: 'auto-complete',
        column: 'autoCompleteStatuses',
        value: (u) => onOff(u.autoCompleteStatuses),
    },
    {
        setting: 'autosave',
        column: 'saveEditsWithoutAsking',
        value: (u) => onOff(u.saveEditsWithoutAsking),
    },
    {
        setting: 'goal',
        column: 'applicationGoalCount',
        value: (u) =>
            u.applicationGoalCount === null
                ? 'none'
                : (bucket(u.applicationGoalCount, GOAL_RANGE) ?? 'none'),
    },
    {
        setting: 'ghosting',
        column: 'ghostedAfterDays',
        value: (u) =>
            u.ghostedAfterDays === null
                ? 'off'
                : (bucket(u.ghostedAfterDays, GHOSTING_RANGE) ?? 'off'),
    },
]

/** One event per tracked setting the save moved, by column, so a move within one range counts. */
function trackSettingChanges<Row>(
    before: Row,
    after: Row,
    settings: TrackedSetting<Row>[],
    during: SettingEvent['during'],
) {
    for (const { setting, column, value } of settings) {
        if (before[column] !== after[column]) {
            track('setting changed', { setting, value: value(after), during })
        }
    }
}

const keep = <T>(value: T) => value
const isoOrNull = (value: Date | null) => value?.toISOString() ?? null

/** Null turns a setting off. */
function nullOr<T>(isValid: (value: T) => boolean, error: () => AppError) {
    return (value: T | null) => {
        if (value !== null && !isValid(value)) throw error()
        return value
    }
}

const USER_WRITERS: Writers<UserValues, typeof schema.userTable.$inferInsert> = {
    firstName: (v) => optionalText(v, 'firstName'),
    lastName: (v) => optionalText(v, 'lastName'),
    email: emailOrNull,
    phone: (v) => optionalText(v, 'phone'),
    location: (v) => optionalText(v, 'location'),
    homeAddress: (v) => optionalText(v, 'homeAddress'),
    links: profileLinksJson,
    journalNotes: (v) => optionalText(v, 'notes'),
    acceptedTosTimeStamp: isoOrNull,
    onboardingCompletedAt: isoOrNull,
    ghostedAfterDays: nullOr(
        (v) => typeof v === 'number' && isValidGhostDays(v),
        () =>
            new AppError('errors.data.userHandler.ghostedDaysOutOfRange', {
                max: MAX_GHOSTED_AFTER_DAYS,
            }),
    ),
    applicationGoalCount: nullOr(
        (v) => typeof v === 'number' && isValidGoalCount(v),
        () => new AppError('errors.data.userHandler.goalCountOutOfRange', { max: MAX_GOAL_COUNT }),
    ),
    applicationGoalPeriod: (v) => {
        if (!GOAL_PERIODS.includes(v))
            throw new AppError('errors.data.userHandler.unknownGoalPeriod')
        return v
    },
    targetAnnualPay: nullOr(
        (v) => typeof v === 'number' && isValidTargetAnnualPay(v),
        () => new AppError('errors.data.userHandler.payTargetNotPositive'),
    ),
    currency: nullOr(
        (v) => typeof v === 'string' && isValidCurrency(v),
        () => new AppError('errors.data.userHandler.currencyCode'),
    ),
    autoCompleteStatuses: keep,
    saveEditsWithoutAsking: keep,
    exportLicensedFonts: keep,
    hiddenProfileLinks: hiddenNetworksJson,
    resumeValidation: validationSettingsJson,
    calendarTarget: (v) => {
        if (!isCalendarTarget(v)) throw new AppError('errors.data.userHandler.unknownCalendar')
        return v
    },
    // The filled-in link goes to shell.openExternal, so only http(s) is stored.
    calendarCustomLink: (v) => {
        const link = optionalText(v, 'calendarCustomLink')
        const problem = link && customLinkProblem(link)
        if (problem) throw problemError(problem)
        return link
    },
    aiPrompts: aiPromptSettingsJson,
}

// The AI columns arrive checked by aiChoiceOf, which needs the row.
const DEVICE_WRITERS: Writers<
    DeviceSettingsValues,
    typeof schema.deviceSettingsTable.$inferInsert
> = {
    telemetryEnabled: keep,
    updateChecksEnabled: keep,
    aiFeaturesEnabled: keep,
    aiWebSearchEnabled: keep,
    aiProvider: keep,
    aiModel: keep,
    aiEffort: keep,
    listingAiModel: keep,
    researchAiModel: keep,
    researchAiEffort: keep,
    interviewAiModel: keep,
    interviewAiEffort: keep,
    resumeAiModel: keep,
    resumeAiEffort: keep,
    resumeAiReview: keep,
    localAiUrl: nullOr(
        isLoopbackUrl,
        () =>
            new AppError('errors.data.userHandler.localAiUrlNotLocal', {
                url: DEFAULT_LOCAL_AI_URL,
            }),
    ),
    localAiContextTokens: (v) => {
        if (!isLocalAiContextSize(v))
            throw new AppError('errors.data.userHandler.localAiContext', {
                min: MIN_LOCAL_AI_CONTEXT_K,
                max: MAX_LOCAL_AI_CONTEXT_K,
            })
        return v
    },
    localAiStallMinutes: (v) => {
        if (!isLocalAiStallMinutes(v))
            throw new AppError('errors.data.userHandler.localAiStall', {
                min: MIN_LOCAL_AI_STALL_MINUTES,
                max: MAX_LOCAL_AI_STALL_MINUTES,
            })
        return v
    },
    theme: nullOr(
        (v) => THEMES.includes(v),
        () => new AppError('errors.data.userHandler.unknownTheme'),
    ),
    language: nullOr(
        (v) => isLocale(v),
        () => new AppError('errors.data.userHandler.unknownLanguage'),
    ),
    activeJobSearchId: keep,
    keyboardShortcuts: shortcutsJson,
}

/** Never null: createSingletonRows makes the row at startup, so a missing one is a bug. */
export async function GetUser() {
    const rows = await getDb()
        .select()
        .from(schema.userTable)
        .where(eq(schema.userTable.id, schema.USER_ID))
        .limit(1)
    if (!rows[0]) throw new Error('user row missing: createSingletonRows runs at startup')
    return mapUser(rows[0])
}

/**
 * Makes the user and this machine's settings rows when they are missing, so every reader
 * can count on both. Runs at startup and in the seeds; a second call changes nothing.
 *
 * The default status options ride along with a new user: they are the one piece
 * of configuration the app cannot usefully start empty (the timeline's "Add event"
 * popup would offer nothing), and the user's insert is the moment that is "first run".
 */
export async function createSingletonRows() {
    await writeTransaction(async (tx) => {
        const [user] = await tx
            .insert(schema.userTable)
            .values({ id: schema.USER_ID, laterStatusesAddedAt: nowIso() })
            .onConflictDoNothing()
            .returning({ id: schema.userTable.id })
        if (user) await insertDefaultStatusOptions(tx)
        await tx
            .insert(schema.deviceSettingsTable)
            .values({ id: schema.DEVICE_SETTINGS_ID })
            .onConflictDoNothing()
    })
}

export async function UpdateUser(patch: UserPatch, replay?: true) {
    const { before, after } = await writeTransaction(async (tx) => {
        const [current] = await tx
            .select()
            .from(schema.userTable)
            .where(eq(schema.userTable.id, schema.USER_ID))
            .limit(1)
        if (!current) throw notFound('user', schema.USER_ID)
        const values = valuesOf(mapUser(current), patch, patchedUser, USER_JSON_COLUMNS)

        const [row] = await tx
            .update(schema.userTable)
            .set({ ...columnsOf(values, USER_WRITERS), objectUpdated: nowIso() })
            .where(eq(schema.userTable.id, schema.USER_ID))
            .returning()

        if (!row) throw notFound('user', schema.USER_ID)

        return { before: mapUser(current), after: mapUser(row) }
    })
    if (replay) return after
    // A setting picked in the save that finishes onboarding was picked during it.
    const onboarding = before.onboardingCompletedAt === null
    trackSettingChanges(before, after, USER_SETTINGS, onboarding ? 'onboarding' : 'later')
    if (onboarding && after.onboardingCompletedAt !== null) {
        const device = await readForUsage(GetDeviceSettings)
        if (device) {
            track('onboarding finished', {
                ai: onOff(device.aiFeaturesEnabled),
                language: shownLanguage(device),
            })
        }
    }
    return after
}

/** Never null, as GetUser. */
export async function GetDeviceSettings() {
    const rows = await getDb()
        .select()
        .from(schema.deviceSettingsTable)
        .where(eq(schema.deviceSettingsTable.id, schema.DEVICE_SETTINGS_ID))
        .limit(1)
    if (!rows[0])
        throw new Error('device settings row missing: createSingletonRows runs at startup')
    return mapDeviceSettings(rows[0])
}

/**
 * Moves main to the picked language, ahead of the page reloading into it. The statuses a new user
 * starts with were written before they could pick, so until onboarding ends the untouched ones follow;
 * after that they are the user's data (docs/i18n.md).
 */
async function changeLanguage(language: DeviceSettings['language']) {
    const before = DEFAULT_STATUS_OPTIONS.map((option) => option.status)
    setLanguage(language)
    const user = await GetUser()
    if (user.onboardingCompletedAt === null) await rewordDefaultStatusOptions(before)
}

/** The resume folders aren't written here: only the `documents:*Folder` channels move them. */
export async function UpdateDeviceSettings(patch: DeviceSettingsPatch) {
    const { current, saved } = await writeTransaction(async (tx) => {
        const [row] = await tx
            .select()
            .from(schema.deviceSettingsTable)
            .where(eq(schema.deviceSettingsTable.id, schema.DEVICE_SETTINGS_ID))
            .limit(1)
        if (!row) throw notFound('deviceSettings', schema.DEVICE_SETTINGS_ID)
        const current = mapDeviceSettings(row)
        const values = valuesOf(current, patch, patchedDeviceSettings, DEVICE_JSON_COLUMNS)
        // Checked only when it moves. A search deleted after it was picked
        // must not make every later settings change fail.
        const search = values.activeJobSearchId
        if (search !== undefined && search !== null && search !== current.activeJobSearchId) {
            await assertLive(tx, schema.jobSearchTable, search, 'jobSearch')
        }
        const checked = { ...values, ...(await aiChoiceOf(values, current)) }

        const [updated] = await tx
            .update(schema.deviceSettingsTable)
            .set({ ...columnsOf(checked, DEVICE_WRITERS), objectUpdated: nowIso() })
            .where(eq(schema.deviceSettingsTable.id, schema.DEVICE_SETTINGS_ID))
            .returning()

        if (!updated) throw notFound('deviceSettings', schema.DEVICE_SETTINGS_ID)

        return { current, saved: mapDeviceSettings(updated) }
    })
    // After the commit, so a failed save doesn't change what's sent; revoking stops the next send.
    setTelemetryConsent(saved.telemetryEnabled)
    // Sharing is turned on in a window that already has focus, so no focus event would follow.
    void noteActive()
    if (saved.language !== current.language) await changeLanguage(saved.language)
    const user = await readForUsage(GetUser)
    if (user) {
        const during = user.onboardingCompletedAt === null ? 'onboarding' : 'later'
        trackSettingChanges(current, saved, DEVICE_SETTINGS, during)
    }
    return saved
}
