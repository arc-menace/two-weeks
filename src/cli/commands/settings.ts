// `settings`, `statuses` and `rules`: what the Settings page edits, minus UI
// state and the profile the journal owns.
import { readFigure } from '../../drafts/compensationDraft'
import { followNameKind } from '../../drafts/statusDraft'
import type {
    ApplicationStatusOption,
    DeviceSettings,
    DeviceSettingsPatch,
    ProConRule,
    User,
    UserPatch,
} from '../../models'
import {
    DEFAULT_STATUS_COLOR,
    STATUS_KINDS,
    STATUS_KIND_LABELS,
    guessStatusKind,
    type StatusKind,
} from '../../shared/applicationStatus'
import { CALENDAR_TARGETS } from '../../shared/calendar'
import { readRating } from '../../shared/companyRating'
import { toHundredths } from '../../shared/compensation'
import { EMPLOYMENT_TYPES, ENGAGEMENT_TYPES, WORKPLACE_TYPES } from '../../shared/jobListing'
import {
    DEFAULT_WEIGHT,
    ITEM_KINDS,
    describeCondition,
    ruleTitle,
    type ProConCondition,
} from '../../shared/prosCons'
import {
    DEFAULT_VALIDATION_SETTINGS,
    resumeValidationPatch,
    VALIDATION_CHECKS,
    type ValidationCheckId,
} from '../../shared/resumeValidation'
import { CliError, type Connection } from '../connection'
import { currentDeviceSettings, currentUser } from '../lookup'
import { byNameOrId, resolveId, shortId, table } from '../format'
import {
    YES,
    choiceValue,
    flagPair,
    intValue,
    textValue,
    undoLine,
    usageError,
    type Command,
    type Options,
    type Output,
    type Values,
} from '../spec'

// ---- statuses ----

const kindLabel = (kind: StatusKind | null) => (kind ? STATUS_KIND_LABELS[kind] : 'None')

/** `--counts-as`: a kind, `none` or empty for none; undefined when not given. */
function kindValue(values: Values): StatusKind | null | undefined {
    const picked = choiceValue(values, 'counts-as', [...STATUS_KINDS, 'none'])
    return picked === 'none' ? null : picked
}

const STATUS_FIELDS: Options = {
    icon: { type: 'string' },
    color: { type: 'string' },
    'counts-as': { type: 'string' },
}

const STATUS_HELP =
    '--icon <name>  --color #rrggbb  ' + `--counts-as <${[...STATUS_KINDS, 'none'].join('|')}>`

export async function listStatuses(app: Connection): Promise<Output> {
    const options = await app.call('applicationStatusOption:getAll')
    const text = options.length
        ? table(
              ['ID', 'NAME', 'COUNTS AS', 'ICON', 'COLOR'],
              options.map((o) => [
                  shortId(o.id),
                  o.status,
                  kindLabel(o.kind),
                  o.icon ?? '',
                  o.color ?? '',
              ]),
          )
        : 'No statuses.'
    return { data: options, text }
}

export async function addStatus(app: Connection, name: string, values: Values): Promise<Output> {
    const kind = kindValue(values)
    const color = textValue(values, 'color')
    // The window's defaults: its color, and the kind guessed from the name until one is picked.
    // No sortOrder, so the handler appends it, as the store does.
    const id = await app.call('applicationStatusOption:create', {
        status: name.trim(),
        icon: textValue(values, 'icon') ?? null,
        color: color === undefined ? DEFAULT_STATUS_COLOR : color,
        kind: kind === undefined ? guessStatusKind(name) : kind,
    })
    const created = await app.call('applicationStatusOption:get', id)
    return {
        data: created,
        text: `Added ${shortId(id)}  ${created?.status ?? name.trim()} (counts as ${kindLabel(created?.kind ?? null)})`,
    }
}

export async function editStatus(app: Connection, given: string, values: Values): Promise<Output> {
    const option = byNameOrId(
        await app.call('applicationStatusOption:getAll'),
        given,
        'status',
        (o) => o.status,
    )
    const name = textValue(values, 'name')
    const icon = textValue(values, 'icon')
    const color = textValue(values, 'color')
    const kind = kindValue(values)
    if ([name, icon, color, kind].every((v) => v === undefined))
        usageError('Nothing to change. Give --name, --icon, --color or --counts-as.')

    const next: ApplicationStatusOption = { ...option }
    if (name !== undefined) {
        next.status = name ?? ''
        // A kind still at the old name's guess follows the new name, as while typing in Settings.
        if (kind === undefined) {
            const followed = followNameKind(option.kind ?? '', option.status, next.status)
            next.kind = followed ? (followed as StatusKind) : null
        }
    }
    if (icon !== undefined) next.icon = icon
    if (color !== undefined) next.color = color
    if (kind !== undefined) next.kind = kind

    const updated = await app.call('applicationStatusOption:update', next)
    return {
        data: updated,
        text: `Updated ${shortId(updated.id)}  ${updated.status} (counts as ${kindLabel(updated.kind)})`,
    }
}

export async function deleteStatus(app: Connection, given: string): Promise<Output> {
    const option = byNameOrId(
        await app.call('applicationStatusOption:getAll'),
        given,
        'status',
        (o) => o.status,
    )
    if (!(await app.call('applicationStatusOption:delete', option.id)))
        throw new CliError(`Status ${shortId(option.id)} was already deleted`)
    const undo = undoLine('status', option.id)
    return {
        data: { id: option.id, deleted: true, restore: undo.restore },
        text: `Deleted ${shortId(option.id)}  ${option.status}\n${undo.text}`,
    }
}

export async function resetStatuses(app: Connection, values: Values): Promise<Output> {
    // The window asks "Replace all statuses with the defaults?" first (SET-9).
    if (!values.yes)
        usageError('This replaces all statuses with the defaults. Run again with --yes to reset.')
    const { options } = await app.call('applicationStatusOption:resetToDefaults')
    return {
        data: options,
        text: `Reset statuses to the defaults: ${options.map((o) => o.status).join(', ')}`,
    }
}

// ---- auto pros and cons ----

type ConditionFlag = {
    flag: string
    type: ProConCondition['type']
    read: (values: Values, flag: string) => Record<string, unknown>
}

function given(values: Values, flag: string): string {
    const text = textValue(values, flag)
    if (!text) usageError(`--${flag} takes a value`)
    return text
}

/** "150k" as Settings reads it, in hundredths a year. */
function amountOf(values: Values, flag: string) {
    const figure = readFigure(given(values, flag))
    if (figure === null || Number.isNaN(figure))
        usageError(`--${flag} must be a yearly amount, like 150k`)
    return { amount: toHundredths(figure) }
}

/** Stars as Settings reads them, in tenths. */
function ratingOf(values: Values, flag: string) {
    const rating = readRating(given(values, flag))
    if (rating === null || Number.isNaN(rating))
        usageError(`--${flag} must be a rating from 1.0 to 5.0`)
    return { rating }
}

const oneOf =
    (key: string, list: readonly { value: string }[]) => (values: Values, flag: string) => ({
        [key]: choiceValue(
            values,
            flag,
            list.map((o) => o.value),
        ),
    })

const CONDITION_FLAGS: ConditionFlag[] = [
    { flag: 'pays-at-least', type: 'payAtLeast', read: amountOf },
    { flag: 'pays-below', type: 'payBelow', read: amountOf },
    { flag: 'offers', type: 'hasItem', read: oneOf('kind', ITEM_KINDS) },
    { flag: 'unlimited-pto', type: 'unlimitedPto', read: () => ({}) },
    { flag: 'no-benefits', type: 'noBenefits', read: () => ({}) },
    { flag: 'workplace', type: 'workplaceIs', read: oneOf('value', WORKPLACE_TYPES) },
    { flag: 'engagement', type: 'engagementIs', read: oneOf('value', ENGAGEMENT_TYPES) },
    { flag: 'employment', type: 'employmentIs', read: oneOf('value', EMPLOYMENT_TYPES) },
    {
        flag: 'onsite-days',
        type: 'onsiteDaysAtLeast',
        read: (values, flag) => {
            const days = intValue(values, flag)
            if (days == null) usageError(`--${flag} takes a value`)
            return { days }
        },
    },
    { flag: 'rating-at-least', type: 'ratingAtLeast', read: ratingOf },
    { flag: 'rating-below', type: 'ratingBelow', read: ratingOf },
    {
        flag: 'location-contains',
        type: 'locationContains',
        read: (values, flag) => ({ text: given(values, flag) }),
    },
]

const BOOLEAN_CONDITIONS = new Set(['unlimited-pto', 'no-benefits'])

const RULE_FIELDS: Options = {
    pro: { type: 'boolean' },
    con: { type: 'boolean' },
    title: { type: 'string' },
    weight: { type: 'string' },
    condition: { type: 'string' },
    ...Object.fromEntries(
        CONDITION_FLAGS.map((c) => [
            c.flag,
            { type: BOOLEAN_CONDITIONS.has(c.flag) ? 'boolean' : 'string' } as const,
        ]),
    ),
}

const valueList = (list: readonly { value: string }[]) => list.map((o) => o.value).join('|')

const RULE_HELP = [
    '--pro | --con  --title <text>  --weight 1-5  and one condition:',
    '--pays-at-least <150k>  --pays-below <150k>  --unlimited-pto  --no-benefits',
    `--offers <${valueList(ITEM_KINDS)}>`,
    `--workplace <${valueList(WORKPLACE_TYPES)}>  --employment <${valueList(EMPLOYMENT_TYPES)}>`,
    `--engagement <${valueList(ENGAGEMENT_TYPES)}>`,
    '--onsite-days <1-7>  --rating-at-least <3.5>  --rating-below <3.5>  --location-contains <text>',
    `--condition <json> (as stored, e.g. '{"type":"noBenefits"}')`,
].join('\n')

/** The one condition the flags give, unchecked: the handler says what's wrong with it. */
function conditionValue(values: Values): unknown {
    const flags = CONDITION_FLAGS.filter((c) => values[c.flag] !== undefined)
    const json = textValue(values, 'condition')
    const count = flags.length + (json === undefined ? 0 : 1)
    if (count === 0) return undefined
    if (count > 1) usageError('Give one condition, not several')
    if (json !== undefined) {
        try {
            return JSON.parse(json ?? '')
        } catch {
            usageError(`--condition must be JSON, like '{"type":"noBenefits"}'`)
        }
    }
    const flag = flags[0]!
    return { type: flag.type, ...flag.read(values, flag.flag) }
}

function weightValue(values: Values): number | undefined {
    const weight = intValue(values, 'weight')
    if (weight === null) usageError('--weight takes a whole number')
    return weight
}

const sign = (rule: Pick<ProConRule, 'side' | 'weight'>) =>
    `${rule.side === 'pro' ? '+' : '−'}${rule.weight}`

const describeRule = (rule: ProConRule) => `${sign(rule)} ${ruleTitle(rule)}`

export async function listRules(app: Connection): Promise<Output> {
    const rules = await app.call('proConRule:getAll')
    const text = rules.length
        ? table(
              ['ID', '', 'TITLE', 'CONDITION'],
              rules.map((r) => [
                  shortId(r.id),
                  sign(r),
                  ruleTitle(r),
                  r.condition ? describeCondition(r.condition) : "can't be read; edit it",
              ]),
          )
        : 'No rules.'
    return { data: rules, text }
}

export async function addRule(app: Connection, values: Values): Promise<Output> {
    const condition = conditionValue(values)
    if (condition === undefined) usageError('Give a condition, like --pays-at-least 150k')
    const id = await app.call('proConRule:create', {
        side: flagPair(values, 'pro', 'con') === false ? 'con' : 'pro',
        title: textValue(values, 'title') ?? null,
        weight: weightValue(values) ?? DEFAULT_WEIGHT,
        condition: condition as ProConCondition,
    })
    const rule = (await app.call('proConRule:getAll')).find((r) => r.id === id)
    return { data: rule, text: `Added ${shortId(id)}  ${rule ? describeRule(rule) : ''}` }
}

async function resolveRule(app: Connection, given: string) {
    return resolveId(await app.call('proConRule:getAll'), given, 'rule', describeRule)
}

export async function editRule(app: Connection, id: string, values: Values): Promise<Output> {
    const rule = await resolveRule(app, id)
    const side = flagPair(values, 'pro', 'con')
    const title = textValue(values, 'title')
    const weight = weightValue(values)
    const condition = conditionValue(values)
    if ([side, title, weight, condition].every((v) => v === undefined))
        usageError('Nothing to change. Give --pro, --con, --title, --weight or a condition.')
    const updated = await app.call('proConRule:update', {
        id: rule.id,
        side: side === undefined ? rule.side : side ? 'pro' : 'con',
        title: title === undefined ? rule.title : title,
        weight: weight ?? rule.weight,
        // An unreadable condition goes as is, so the handler asks for a new one.
        condition: (condition ?? rule.condition) as ProConCondition,
    })
    return { data: updated, text: `Updated ${shortId(updated.id)}  ${describeRule(updated)}` }
}

export async function deleteRule(app: Connection, id: string): Promise<Output> {
    const rule = await resolveRule(app, id)
    if (!(await app.call('proConRule:delete', rule.id)))
        throw new CliError(`Rule ${shortId(rule.id)} was already deleted`)
    const undo = undoLine('rule', rule.id)
    return {
        data: { id: rule.id, deleted: true, restore: undo.restore },
        text: `Deleted ${shortId(rule.id)}  ${describeRule(rule)}\n${undo.text}`,
    }
}

// ---- scalar settings ----

/** Both rows as one, since a setting doesn't care which of them holds it. */
type SettingsView = User & Omit<DeviceSettings, 'id' | 'objectCreated' | 'objectUpdated'>

type Setting = {
    key: string
    /** What `show` prints and `set` reports back. */
    show: (rows: SettingsView) => string
    /** What --json shows. */
    value: (rows: SettingsView) => unknown
    /** The fields a typed value changes, on whichever row has them. */
    patch: (rows: SettingsView, raw: string, key: string) => UserPatch & DeviceSettingsPatch
}

function onOff(raw: string, key: string): boolean {
    const text = raw.trim().toLowerCase()
    if (text === 'on' || text === 'true') return true
    if (text === 'off' || text === 'false') return false
    usageError(`${key} takes on or off`)
}

/** Empty or `off` turns the setting off. */
function wholeOrOff(raw: string, key: string): number | null {
    const text = raw.trim()
    if (!text || text.toLowerCase() === 'off') return null
    const n = Number(text)
    if (!Number.isInteger(n)) usageError(`${key} must be a whole number`)
    return n
}

const textOrNull = (raw: string) => raw.trim() || null
const shown = (value: string | number | null) => (value === null ? '' : String(value))
const onOffText = (on: boolean) => (on ? 'on' : 'off')

function boolSetting(key: string, field: BooleanKey): Setting {
    return {
        key,
        show: (u) => onOffText(u[field]),
        value: (u) => u[field],
        patch: (_u, raw, k) => ({ [field]: onOff(raw, k) }),
    }
}

type BooleanKey = {
    [K in keyof SettingsView]: SettingsView[K] extends boolean ? K : never
}[keyof SettingsView]

const checksOf = (u: SettingsView) => u.resumeValidation ?? DEFAULT_VALIDATION_SETTINGS

/** "Page count" → `check-page-count`. */
const checkKey = (label: string) => `check-${label.toLowerCase().replace(/\s+/g, '-')}`

function checkSetting(id: ValidationCheckId, label: string): Setting {
    const on = (u: SettingsView) => !checksOf(u).disabled.includes(id)
    return {
        key: checkKey(label),
        show: (u) => onOffText(on(u)),
        value: on,
        // This check alone, so a change to another one meanwhile survives (sc-729).
        patch: (_u, raw, k) => ({
            resumeValidation: resumeValidationPatch({ checks: { [id]: onOff(raw, k) } }),
        }),
    }
}

function limitSetting(key: string, field: 'maxPages' | 'maxFileSizeKb'): Setting {
    return {
        key,
        show: (u) => String(checksOf(u)[field]),
        value: (u) => checksOf(u)[field],
        patch: (_u, raw, k) => {
            // A limit can't be turned off.
            const limit = wholeOrOff(raw, k)
            if (limit === null) usageError(`${k} must be a whole number`)
            return { resumeValidation: resumeValidationPatch({ [field]: limit }) }
        },
    }
}

export const SETTINGS: Setting[] = [
    boolSetting('auto-complete', 'autoCompleteStatuses'),
    boolSetting('save-without-asking', 'saveEditsWithoutAsking'),
    boolSetting('ai', 'aiFeaturesEnabled'),
    {
        key: 'goal',
        show: (u) => (u.applicationGoalCount === null ? 'off' : String(u.applicationGoalCount)),
        value: (u) => u.applicationGoalCount,
        patch: (_u, raw, k) => ({ applicationGoalCount: wholeOrOff(raw, k) }),
    },
    {
        key: 'goal-period',
        show: (u) => u.applicationGoalPeriod,
        value: (u) => u.applicationGoalPeriod,
        patch: (_u, raw) => ({
            applicationGoalPeriod: raw.trim().toLowerCase() as User['applicationGoalPeriod'],
        }),
    },
    {
        key: 'ghosted-after',
        show: (u) => (u.ghostedAfterDays === null ? 'off' : `${u.ghostedAfterDays} days`),
        value: (u) => u.ghostedAfterDays,
        patch: (_u, raw, k) => ({ ghostedAfterDays: wholeOrOff(raw, k) }),
    },
    {
        key: 'pay-target',
        // Whole currency, as the field shows it and `set` reads it back.
        show: (u) => shown(u.targetAnnualPay === null ? null : u.targetAnnualPay / 100),
        value: (u) => u.targetAnnualPay,
        patch: (_u, raw, k) => {
            const figure = readFigure(raw)
            if (figure !== null && Number.isNaN(figure))
                usageError(`${k} must be a yearly amount, like 150k`)
            return { targetAnnualPay: figure === null ? null : toHundredths(figure) }
        },
    },
    {
        key: 'currency',
        show: (u) => shown(u.currency),
        value: (u) => u.currency,
        // Upper-cased as the Settings field does.
        patch: (_u, raw) => ({ currency: textOrNull(raw.toUpperCase()) }),
    },
    {
        key: 'home-address',
        show: (u) => shown(u.homeAddress),
        value: (u) => u.homeAddress,
        patch: (_u, raw) => ({ homeAddress: textOrNull(raw) }),
    },
    {
        key: 'calendar',
        show: (u) => u.calendarTarget,
        value: (u) => u.calendarTarget,
        patch: (_u, raw) => ({
            calendarTarget: raw.trim().toLowerCase() as User['calendarTarget'],
        }),
    },
    {
        key: 'calendar-link',
        show: (u) => shown(u.calendarCustomLink),
        value: (u) => u.calendarCustomLink,
        patch: (_u, raw) => ({ calendarCustomLink: textOrNull(raw) }),
    },
    ...VALIDATION_CHECKS.map((c) => checkSetting(c.id, c.label)),
    limitSetting('page-limit', 'maxPages'),
    limitSetting('size-limit-kb', 'maxFileSizeKb'),
]

function settingNamed(key: string): Setting {
    const setting = SETTINGS.find((s) => s.key === key.trim().toLowerCase())
    if (!setting)
        usageError(`Unknown setting "${key}". Settings: ${SETTINGS.map((s) => s.key).join(', ')}`)
    return setting
}

async function currentRows(app: Connection) {
    const [user, device] = await Promise.all([currentUser(app), currentDeviceSettings(app)])
    return { user, device, rows: { ...device, ...user } }
}

export async function showSettings(app: Connection): Promise<Output> {
    const { rows } = await currentRows(app)
    return {
        data: Object.fromEntries(SETTINGS.map((s) => [s.key, s.value(rows)])),
        text: table(
            ['SETTING', 'VALUE'],
            SETTINGS.map((s) => [s.key, s.show(rows)]),
        ),
    }
}

export async function setSetting(app: Connection, key: string, raw: string): Promise<Output> {
    const setting = settingNamed(key)
    const { user, device, rows } = await currentRows(app)
    const patch = setting.patch(rows, raw, setting.key)
    // Each setting lives on one row; the other is left unwritten.
    const fields = Object.keys(patch)
    const onDevice = fields.some((field) => field in device && !(field in user))
    if (onDevice && fields.some((field) => field in user)) {
        throw new Error(`${setting.key} changes both the user and device rows`)
    }
    const updated = onDevice
        ? { ...user, ...(await app.call('deviceSettings:update', patch)) }
        : { ...device, ...(await app.call('user:update', patch)) }
    const now = setting.show(updated)
    return {
        data: { key: setting.key, value: setting.value(updated) },
        text: now ? `${setting.key} is now ${now}` : `Cleared ${setting.key}`,
    }
}

export const commands: Command[] = [
    {
        usage: 'settings show',
        summary: 'The settings `settings set` changes, and their values',
        run: (app) => showSettings(app),
    },
    {
        usage: 'settings set <key> <value>',
        summary: 'Change one setting; an empty value clears it',
        help:
            'on/off: auto-complete, save-without-asking, ai, check-<resume check>\n' +
            'goal <count|off>  goal-period <day|week|month>  ghosted-after <days|off>\n' +
            'pay-target <150k>  currency <USD>  home-address <text>\n' +
            `calendar <${CALENDAR_TARGETS.join('|')}>  calendar-link <url>  page-limit <n>  size-limit-kb <n>`,
        run: (app, [key, value]) => setSetting(app, key!, value!),
    },
    {
        usage: 'statuses list',
        summary: 'The statuses steps are made from, in picker order',
        run: (app) => listStatuses(app),
    },
    {
        usage: 'statuses add <name>',
        summary: 'Add a status at the end of the list',
        help: `${STATUS_HELP}\n--counts-as defaults to a guess from the name`,
        options: STATUS_FIELDS,
        run: (app, [name], v) => addStatus(app, name!, v),
    },
    {
        usage: 'statuses edit <name|id>',
        summary: 'Change a status; steps made from it keep their copy',
        help: `--name <text>  ${STATUS_HELP}`,
        options: { ...STATUS_FIELDS, name: { type: 'string' } },
        run: (app, [given], v) => editStatus(app, given!, v),
    },
    {
        usage: 'statuses delete <name|id>',
        summary: 'Delete a status; steps made from it are kept',
        run: (app, [given]) => deleteStatus(app, given!),
    },
    {
        usage: 'statuses reset',
        summary: 'Replace every status with the defaults (needs --yes)',
        options: YES,
        run: (app, _args, v) => resetStatuses(app, v),
    },
    {
        usage: 'rules list',
        summary: 'Auto pros and cons',
        run: (app) => listRules(app),
    },
    {
        usage: 'rules add',
        summary: 'Add an auto pro (default) or con',
        help: RULE_HELP,
        options: RULE_FIELDS,
        run: (app, _args, v) => addRule(app, v),
    },
    {
        usage: 'rules edit <id>',
        summary: 'Change an auto pro or con',
        help: RULE_HELP.replace(' and one condition:', ' and at most one condition:'),
        options: RULE_FIELDS,
        run: (app, [id], v) => editRule(app, id!, v),
    },
    {
        usage: 'rules delete <id>',
        summary: 'Delete an auto pro or con',
        run: (app, [id]) => deleteRule(app, id!),
    },
]
