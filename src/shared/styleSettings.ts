// The Style form's knobs as data. STYLE_SETTINGS (sc-319) are the built-in keys, which
// two-weeks.lua checks by rules generated from this list (sc-532, styleSettingsLua.ts);
// a style that exports `settings` (sc-320) declares its own,
// checked here instead and passed as data. The form only reads this description.
//
// The built-in settings' words are the app's, read in its language; a declared setting's label and
// group are the style's own. Main builds a declared schema, so its fallbacks are main's language.
import { formatChoiceList, formatList, t } from '../i18n'
import type { DocumentKind } from './documents'
import { option } from './labels'
import { MAX_PAGE_LIMIT, MAX_PAGES_KEY } from './resumeValidation'

export type StyleSettingOption = { value: string; label: string }

export type StyleSetting = {
    key: string
    group: string
    label: string
    /** `choice` and `boolean` pick from `options`; `font` from the fonts a render can use. */
    type: 'choice' | 'boolean' | 'font' | 'length' | 'color' | 'number'
    options?: readonly StyleSettingOption[]
    /** The value an unset key renders with; none when the style decides. A built-in default reaches every style through two-weeks.lua. */
    default?: string | Readonly<Record<DocumentKind, string>>
    /** A built-in length's largest number per unit, and its smallest. */
    units?: Readonly<Record<string, number>>
    min?: number
    /** A declared number's bounds; a declared length's in pt. */
    range?: { min?: number; max?: number }
    /** The unit of a bare number. */
    bareUnit?: string
    /** A number that must be whole. */
    whole?: boolean
    /** Shown when a typed value isn't one two-weeks.lua takes. */
    hint?: string
}

export const STYLE_SETTINGS: readonly StyleSetting[] = [
    {
        key: 'paper',
        get group() {
            return t('shared.styleSettings.groups.page')
        },
        get label() {
            return t('shared.styleSettings.settings.paper.label')
        },
        type: 'choice',
        options: [
            option('letter', 'shared.styleSettings.settings.paper.options.letter'),
            option('a4', 'shared.styleSettings.settings.paper.options.a4'),
        ],
        default: 'letter',
    },
    {
        key: 'margin',
        get group() {
            return t('shared.styleSettings.groups.page')
        },
        get label() {
            return t('shared.styleSettings.settings.margin.label')
        },
        type: 'length',
        default: { resume: '0.6in', 'cover-letter': '1in' },
        units: { in: 2, cm: 5, mm: 50, pt: 144 },
        min: 0,
        get hint() {
            return t('shared.styleSettings.settings.margin.hint')
        },
    },
    {
        key: 'font',
        get group() {
            return t('shared.styleSettings.groups.text')
        },
        get label() {
            return t('shared.styleSettings.settings.font.label')
        },
        type: 'font',
    },
    {
        key: 'font-size',
        get group() {
            return t('shared.styleSettings.groups.text')
        },
        get label() {
            return t('shared.styleSettings.settings.fontSize.label')
        },
        type: 'length',
        default: { resume: '10.5pt', 'cover-letter': '11pt' },
        units: { pt: 16 },
        min: 7,
        bareUnit: 'pt',
        get hint() {
            return t('shared.styleSettings.settings.fontSize.hint')
        },
    },
    {
        key: 'line-spacing',
        get group() {
            return t('shared.styleSettings.groups.text')
        },
        get label() {
            return t('shared.styleSettings.settings.lineSpacing.label')
        },
        type: 'choice',
        options: [
            option('tight', 'shared.styleSettings.settings.lineSpacing.options.tight'),
            option('normal', 'shared.styleSettings.settings.lineSpacing.options.normal'),
            option('relaxed', 'shared.styleSettings.settings.lineSpacing.options.relaxed'),
        ],
    },
    {
        key: 'accent',
        get group() {
            return t('shared.styleSettings.groups.headings')
        },
        get label() {
            return t('shared.styleSettings.settings.accent.label')
        },
        type: 'color',
        default: '#1f4e79',
        get hint() {
            return t('shared.styleSettings.settings.accent.hint')
        },
    },
    {
        key: 'heading-case',
        get group() {
            return t('shared.styleSettings.groups.headings')
        },
        get label() {
            return t('shared.styleSettings.settings.headingCase.label')
        },
        type: 'choice',
        options: [
            option('upper', 'shared.styleSettings.settings.headingCase.options.upper'),
            option('as-written', 'shared.styleSettings.settings.headingCase.options.asWritten'),
        ],
    },
    {
        key: 'heading-rule',
        get group() {
            return t('shared.styleSettings.groups.headings')
        },
        get label() {
            return t('shared.styleSettings.settings.headingRule.label')
        },
        type: 'boolean',
        options: [
            option('true', 'shared.styleSettings.settings.headingRule.options.shown'),
            option('false', 'shared.styleSettings.settings.headingRule.options.hidden'),
        ],
    },
    {
        key: 'name-align',
        get group() {
            return t('shared.styleSettings.groups.header')
        },
        get label() {
            return t('shared.styleSettings.settings.nameAlign.label')
        },
        type: 'choice',
        options: [
            option('center', 'shared.styleSettings.settings.nameAlign.options.center'),
            option('left', 'shared.styleSettings.settings.nameAlign.options.left'),
        ],
    },
    {
        key: 'contact-separator',
        get group() {
            return t('shared.styleSettings.groups.header')
        },
        get label() {
            return t('shared.styleSettings.settings.contactSeparator.label')
        },
        type: 'choice',
        options: [
            option('|', 'shared.styleSettings.settings.contactSeparator.options.bar'),
            option('·', 'shared.styleSettings.settings.contactSeparator.options.middleDot'),
            option('•', 'shared.styleSettings.settings.contactSeparator.options.bullet'),
        ],
    },
]

/**
 * Not a look setting: the document's own page limit for the resume checks
 * (sc-294), shown in the form under every style, as the app reads it, not the style.
 */
export const MAX_PAGES_SETTING: StyleSetting = {
    key: MAX_PAGES_KEY,
    get group() {
        return t('shared.styleSettings.groups.checks')
    },
    get label() {
        return t('shared.styleSettings.settings.maxPages.label')
    },
    type: 'number',
    range: { min: 1, max: MAX_PAGE_LIMIT },
    whole: true,
    get hint() {
        return t('shared.styleSettings.settings.maxPages.hint', { max: MAX_PAGE_LIMIT })
    },
}

/** What `documents:styleOptions` returns. */
export type StyleFormOptions = {
    /** Font families a render can use, as typst names them. */
    fonts: string[]
    /** Families only installed on this computer (sc-417); picking one copies it into `.fonts/`. */
    systemFonts: string[]
    /** Every family installed on this computer, copied in or not, so the form can draw it in itself. */
    installedFonts: string[]
}

/** A font file that went into `.fonts/` as `to` because a different file already had the name `from` (sc-524). */
export type RenamedFont = { from: string; to: string }

/** What `documents:addFont` returns: the file's name in `.fonts/` and the families it holds. */
export type AddedFont = { name: string; families: string[]; renamed: RenamedFont | null }

/** The note for fonts added under a new name; `done` false words it for an install not yet made. */
export function renamedFontsNote(renamed: RenamedFont[], done = true): string | null {
    if (!renamed.length) return null
    const S = 'shared.styleSettings.renamedFonts'
    if (renamed.length === 1) {
        const { from, to } = renamed[0]!
        return t(done ? `${S}.oneDone` : `${S}.onePending`, { from, to })
    }
    // A unit list: comma-joined pairs, no "and" before the last
    const pairs = formatList(
        renamed.map(({ from, to }) => t(`${S}.pair`, { from, to })),
        'unit',
    )
    return t(done ? `${S}.manyDone` : `${S}.manyPending`, { pairs })
}

/**
 * What `documents:styleSchema` returns: `fixed` for a look without `settings`
 * (or a full template without saved settings, sc-324), so the form shows STYLE_SETTINGS and a note.
 */
export type StyleSchema =
    | { kind: 'fixed' }
    | { kind: 'declared'; settings: StyleSetting[]; skipped: string[] }
    | { kind: 'error'; message: string }

/** Front matter keys the app or the style contract already uses. */
const RESERVED_KEYS = new Set([
    'id',
    'kind',
    'template',
    'template-name',
    'forkedFrom',
    'name',
    'email',
    'phone',
    'location',
    'links',
    'contact',
    'date',
    'recipient',
    'recipient-title',
    'company',
    'address',
    'body',
    MAX_PAGES_KEY,
])
const KEY = /^[a-z][a-z0-9-]{0,39}$/
const MAX_DECLARED = 50
const DECLARED_TYPES = ['color', 'choice', 'length', 'number', 'boolean', 'font'] as const

/** Points per unit for declared lengths. */
const PT_PER: Readonly<Record<string, number>> = { pt: 1, mm: 72 / 25.4, cm: 72 / 2.54, in: 72 }

const isRecord = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v)

/** A typst length as the schema query writes it: `(length: <pt, or none for em>, ..)`. */
const ptOf = (v: unknown) =>
    isRecord(v) && typeof v.length === 'number' && Number.isFinite(v.length) ? v.length : undefined
const numberOf = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const shortText = (v: unknown, max: number) =>
    typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : undefined

const lengthText = (pt: number, unit: string) => `${Number((pt / PT_PER[unit]!).toFixed(4))}${unit}`

function humanize(key: string) {
    const words = key.replace(/-/g, ' ')
    return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Which range message a declared number or length's hint takes. */
function rangeKind(min: string | undefined, max: string | undefined) {
    if (min && max) return 'between'
    if (min) return 'atLeast'
    return max ? 'upTo' : 'any'
}

/**
 * A declared choice option: a string, or `(value: .., label: ..)` to show a friendlier name (sc-650).
 * Values are trimmed, as `settingValue` trims front matter, or a padded one could never match (sc-721).
 */
function choiceOption(option: unknown): StyleSettingOption | undefined {
    const raw = isRecord(option) ? option.value : option
    const value = typeof raw === 'string' ? raw.trim() : ''
    if (!value) return undefined
    const label = isRecord(option) ? shortText(option.label, 60) : undefined
    return { value, label: label ?? value }
}

/** One declared entry as a setting, or why the form skips it. */
function declaredSetting(key: string, entry: Record<string, unknown>): StyleSetting | string {
    const type = entry.type
    const D = 'shared.styleSettings.declared'
    if (typeof type !== 'string') return t(`${D}.noType`)
    if (!(DECLARED_TYPES as readonly string[]).includes(type))
        return t(`${D}.unknownType`, { type: type.slice(0, 40) })
    const base = {
        key,
        group: shortText(entry.group, 40) ?? t(`${D}.group`),
        label: shortText(entry.label, 60) ?? humanize(key),
    }
    const given = entry.default
    switch (type as (typeof DECLARED_TYPES)[number]) {
        case 'color': {
            const hex = isRecord(given) && typeof given.color === 'string' ? given.color : undefined
            return { ...base, type: 'color', default: hex, hint: t(`${D}.colorHint`) }
        }
        case 'font':
            return { ...base, type: 'font', default: shortText(given, 100) }
        case 'boolean':
            return {
                ...base,
                type: 'boolean',
                options: [
                    { value: 'true', label: t(`${D}.on`) },
                    { value: 'false', label: t(`${D}.off`) },
                ],
                default: typeof given === 'boolean' ? String(given) : undefined,
            }
        case 'choice': {
            const list: unknown[] = Array.isArray(entry.options) ? entry.options : []
            const options = list.map(choiceOption).filter((o) => o !== undefined)
            if (options.length === 0 || options.length !== list.length || options.length > 50)
                return t(`${D}.badOptions`)
            const values = options.map((o) => o.value)
            const fallback = typeof given === 'string' ? given.trim() : undefined
            // Two picker rows would write the same thing (sc-701).
            const repeated = values.find((v, i) => values.indexOf(v) !== i)
            if (repeated !== undefined)
                return t(`${D}.repeatedOption`, { value: repeated.slice(0, 40) })
            return {
                ...base,
                type: 'choice',
                options,
                default: fallback !== undefined && values.includes(fallback) ? fallback : undefined,
                hint: formatChoiceList(values),
            }
        }
        case 'number': {
            const min = numberOf(entry.min)
            const max = numberOf(entry.max)
            const n = numberOf(given)
            const shown = (v: number | undefined) => (v === undefined ? undefined : String(v))
            return {
                ...base,
                type: 'number',
                range: { min, max },
                default: shown(n),
                hint: t(`${D}.number.${rangeKind(shown(min), shown(max))}`, {
                    min: shown(min) ?? '',
                    max: shown(max) ?? '',
                }),
            }
        }
        case 'length': {
            const unit = typeof entry.unit === 'string' && entry.unit in PT_PER ? entry.unit : 'pt'
            const min = ptOf(entry.min)
            const max = ptOf(entry.max)
            const pt = ptOf(given)
            const shown = (v: number | undefined) =>
                v === undefined ? undefined : lengthText(v, unit)
            return {
                ...base,
                type: 'length',
                range: { min, max },
                bareUnit: unit,
                default: shown(pt),
                hint: t(`${D}.length.${rangeKind(shown(min), shown(max))}`, {
                    min: shown(min) ?? '',
                    max: shown(max) ?? '',
                    example: shown(pt) ?? `1${unit}`,
                }),
            }
        }
    }
}

/** A built-in key the style declares: the built-in control, with the style's default when it has none. */
function builtInSetting(setting: StyleSetting, entry: Record<string, unknown>): StyleSetting {
    if (setting.default !== undefined) return setting
    const declared = declaredSetting(setting.key, { ...entry, type: setting.type })
    const value = typeof declared === 'string' ? undefined : declared.default
    const usable =
        typeof value === 'string' &&
        (!setting.options || setting.options.some((o) => o.value === value))
    return usable ? { ...setting, default: value } : setting
}

/** The form's settings from what the schema query read; null is a style without `settings`. */
export function schemaFrom(raw: unknown): StyleSchema {
    if (raw === null || raw === undefined) return { kind: 'fixed' }
    if (!isRecord(raw)) return { kind: 'error', message: t('shared.styleSettings.notDictionary') }
    const settings: StyleSetting[] = []
    const skipped: string[] = []
    for (const [key, entry] of Object.entries(raw).slice(0, MAX_DECLARED)) {
        const name = key.length > 40 ? `${key.slice(0, 40)}…` : key
        const skip = (reason: string) =>
            skipped.push(t('shared.styleSettings.skipped.entry', { name, reason }))
        if (!KEY.test(key)) skip(t('shared.styleSettings.skipped.badKey'))
        else if (RESERVED_KEYS.has(key)) skip(t('shared.styleSettings.skipped.reserved'))
        else if (!isRecord(entry)) skip(t('shared.styleSettings.skipped.notDictionary'))
        else {
            const builtIn = STYLE_SETTINGS.find((s) => s.key === key)
            const setting = builtIn ? builtInSetting(builtIn, entry) : declaredSetting(key, entry)
            if (typeof setting === 'string') skip(setting)
            else settings.push(setting)
        }
    }
    return { kind: 'declared', settings, skipped }
}

/** Checked by two-weeks.lua and passed as raw typst, rather than as data. */
export const isBuiltIn = (setting: StyleSetting) =>
    STYLE_SETTINGS.some((s) => s.key === setting.key)

export function settingDefault(setting: StyleSetting, kind: DocumentKind): string | null {
    const value = setting.default
    if (value === undefined) return null
    return typeof value === 'string' ? value : value[kind]
}

/** The front matter value as the form shows it; '' when unset. */
export function settingValue(data: Record<string, unknown> | null, key: string): string {
    const value = data?.[key]
    if (typeof value === 'string') return value.trim()
    return typeof value === 'number' || typeof value === 'boolean' ? String(value) : ''
}

const NUMBER = /^-?\d*\.?\d+$/
const DECLARED_LENGTH = /^(-?\d*\.?\d+)\s*(pt|mm|cm|in)?$/i

const inRange = (n: number, range: StyleSetting['range']) =>
    n >= (range?.min ?? -Infinity) && n <= (range?.max ?? Infinity)

/** Why a value is refused, as the form shows it under the field. */
function refusal(setting: StyleSetting): string {
    switch (setting.type) {
        case 'choice':
            return setting.hint ?? formatChoiceList(setting.options?.map((o) => o.value) ?? [])
        case 'boolean':
            return t('shared.styleSettings.problems.trueOrFalse')
        case 'font':
            return t('shared.styleSettings.problems.fontName')
        default:
            return setting.hint ?? t('shared.styleSettings.problems.notAValue')
    }
}

/** The refusal as the render words it, after "<key> must be "; a choice keeps its values' case. */
export function settingMustBe(setting: StyleSetting): string {
    const text = refusal(setting)
    return setting.type === 'choice' ? text : text.charAt(0).toLowerCase() + text.slice(1)
}

/**
 * Null when the render would take `value`, else why not. two-weeks.lua runs the
 * same checks on the built-in keys, from rules generated out of STYLE_SETTINGS (styleSettingsLua.ts).
 */
export function settingProblem(setting: StyleSetting, value: string): string | null {
    const problem = refusal(setting)
    switch (setting.type) {
        case 'color':
            return /^#[0-9a-f]{6}$/i.test(value) ? null : problem
        case 'length': {
            if (!setting.units) {
                const match = DECLARED_LENGTH.exec(value)
                const unit = (match?.[2] || setting.bareUnit || 'pt').toLowerCase()
                return match && inRange(Number(match[1]) * PT_PER[unit]!, setting.range)
                    ? null
                    : problem
            }
            const match = /^(\d*\.?\d+)\s*([a-z]*)$/i.exec(value)
            const unit = match?.[2] || setting.bareUnit || ''
            const max = setting.units[unit]
            const n = Number(match?.[1])
            return match && max !== undefined && n <= max && n >= (setting.min ?? 0)
                ? null
                : problem
        }
        case 'number':
            return NUMBER.test(value) &&
                inRange(Number(value), setting.range) &&
                (!setting.whole || Number.isInteger(Number(value)))
                ? null
                : problem
        case 'boolean':
            return value === 'true' || value === 'false' ? null : problem
        case 'choice': {
            // two-weeks.lua also takes a built-in choice typed in capitals; a declared one reaches the style as typed.
            const same = isBuiltIn(setting)
                ? (o: StyleSettingOption) => o.value === value || o.value === value.toLowerCase()
                : (o: StyleSettingOption) => o.value === value
            return setting.options?.some(same) ? null : problem
        }
        case 'font':
            // eslint-disable-next-line no-control-regex
            return [...value].length <= 100 && !/[\u0000-\u001f\u007f]/.test(value) ? null : problem
    }
}

/** A checked value as the glue reads it from JSON: colors and lengths tagged, lengths in pt. */
function settingData(setting: StyleSetting, value: string): unknown {
    switch (setting.type) {
        case 'color':
            return { color: value.toLowerCase() }
        case 'length': {
            const match = DECLARED_LENGTH.exec(value)!
            const unit = (match[2] || setting.bareUnit || 'pt').toLowerCase()
            return { length: Number(match[1]) * PT_PER[unit]! }
        }
        case 'number':
            return Number(value)
        case 'boolean':
            return value === 'true'
        default:
            return value
    }
}

/**
 * The declared settings set in front matter, as the data the glue hands the
 * style (through `sys.inputs`, never typst source), or the first bad one with
 * the render's message for it.
 */
export function declaredValues(
    settings: readonly StyleSetting[],
    data: Record<string, unknown> | null,
): { values: Record<string, unknown> } | { key: string; message: string } {
    const values: Record<string, unknown> = {}
    for (const setting of settings) {
        if (isBuiltIn(setting)) continue
        const value = settingValue(data, setting.key)
        if (!value) continue
        if (settingProblem(setting, value)) {
            const must = settingMustBe(setting)
            return {
                key: setting.key,
                message: t('shared.styleSettings.mustBe', { key: setting.key, must, value }),
            }
        }
        values[setting.key] = settingData(setting, value)
    }
    return { values }
}

const PLAIN_SCALAR = /^[\w.][\w .-]*$/
const YAML_WORDS = /^(?:true|false|yes|no|on|off|y|n|null|~)$/i

/** `value` as the YAML text after `key: `; booleans stay bare. */
export function yamlValue(setting: StyleSetting, value: string) {
    if (setting.type === 'boolean') return value
    return PLAIN_SCALAR.test(value) && !YAML_WORDS.test(value) && value === value.trim()
        ? value
        : JSON.stringify(value)
}
