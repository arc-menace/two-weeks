// Resume validation (sc-368): what the checks are, the user's settings for them,
// and the checks themselves, run on a rendered PDF as read by openResume/.
// Same import rules as ipcContract.ts: no electron, no node, no drizzle.
import { formatNumber, t, type MessageKey } from '../i18n'
import { asColumnPatch, type ColumnPatch } from './columnPatch'
import { frontMatterLines, parseFrontMatter, type DocumentKind } from './documents'
import { STARTER_PLACEHOLDERS } from './documentStarters'
import type { RenderNotice } from './render'
import { parseResume, type PdfText, type Resume, type ResumeSectionToLines } from './openResume'
import { WORK_EXPERIENCE_KEYWORDS_LOWERCASE } from './openResume/extract-resume-from-sections/extract-work-experience'

const RESUME_ONLY: readonly DocumentKind[] = ['resume']
const EVERY_KIND: readonly DocumentKind[] = ['resume', 'cover-letter']

/** In the order results and settings list them. */
export const VALIDATION_CHECKS = [
    {
        id: 'pages',
        get label() {
            return t('shared.resumeValidation.checks.pages.label')
        },
        description: null,
        kinds: EVERY_KIND,
    },
    {
        id: 'fileSize',
        get label() {
            return t('shared.resumeValidation.checks.fileSize.label')
        },
        description: null,
        kinds: EVERY_KIND,
    },
    {
        id: 'text',
        get label() {
            return t('shared.resumeValidation.checks.text.label')
        },
        get description() {
            return t('shared.resumeValidation.checks.text.description')
        },
        kinds: EVERY_KIND,
    },
    {
        id: 'placeholders',
        get label() {
            return t('shared.resumeValidation.checks.placeholders.label')
        },
        get description() {
            return t('shared.resumeValidation.checks.placeholders.description')
        },
        kinds: EVERY_KIND,
        // A template keeps the starter text on purpose.
        templates: false,
    },
    {
        id: 'contact',
        get label() {
            return t('shared.resumeValidation.checks.contact.label')
        },
        get description() {
            return t('shared.resumeValidation.checks.contact.description')
        },
        kinds: RESUME_ONLY,
    },
    {
        id: 'sections',
        get label() {
            return t('shared.resumeValidation.checks.sections.label')
        },
        get description() {
            return t('shared.resumeValidation.checks.sections.description')
        },
        kinds: RESUME_ONLY,
    },
    {
        id: 'dates',
        get label() {
            return t('shared.resumeValidation.checks.dates.label')
        },
        get description() {
            return t('shared.resumeValidation.checks.dates.description')
        },
        kinds: RESUME_ONLY,
    },
    {
        id: 'order',
        get label() {
            return t('shared.resumeValidation.checks.order.label')
        },
        get description() {
            return t('shared.resumeValidation.checks.order.description')
        },
        kinds: RESUME_ONLY,
    },
    {
        id: 'keywords',
        get label() {
            return t('shared.resumeValidation.checks.keywords.label')
        },
        get description() {
            return t('shared.resumeValidation.checks.keywords.description')
        },
        kinds: RESUME_ONLY,
        // No application links a template, so on one this could only ever be skipped.
        templates: false,
    },
    {
        id: 'hidden',
        get label() {
            return t('shared.resumeValidation.checks.hidden.label')
        },
        get description() {
            return t('shared.resumeValidation.checks.hidden.description')
        },
        kinds: EVERY_KIND,
    },
    {
        id: 'fonts',
        get label() {
            return t('shared.resumeValidation.checks.fonts.label')
        },
        get description() {
            return t('shared.resumeValidation.checks.fonts.description')
        },
        kinds: EVERY_KIND,
    },
] as const satisfies readonly {
    id: string
    label: string
    /** Null when the label and its limit field say it all. */
    description: string | null
    kinds: readonly DocumentKind[]
    /** False for a check that doesn't run on a template. */
    templates?: boolean
}[]

export type ValidationCheckId = (typeof VALIDATION_CHECKS)[number]['id']

export type ResumeValidationSettings = {
    /** Checks the user turned off. */
    disabled: ValidationCheckId[]
    maxPages: number
    maxFileSizeKb: number
}

export const MAX_PAGE_LIMIT = 20
/** 50 MB, the largest PDF the preview opens. */
export const MAX_FILE_SIZE_LIMIT_KB = 50 * 1024

export const DEFAULT_VALIDATION_SETTINGS: ResumeValidationSettings = {
    disabled: [],
    maxPages: 1,
    maxFileSizeKb: 1024,
}

function isWholeNumberIn(value: unknown, max: number) {
    if (value === null || value === '' || typeof value === 'boolean') return false
    const n = Number(value)
    return Number.isInteger(n) && n >= 1 && n <= max
}

export const isValidPageLimit = (value: unknown) => isWholeNumberIn(value, MAX_PAGE_LIMIT)
export const isValidFileSizeLimit = (value: unknown) =>
    isWholeNumberIn(value, MAX_FILE_SIZE_LIMIT_KB)

/**
 * Missing keys take their defaults and unknown check ids are dropped. Null when
 * `value` isn't an object or a key it has is the wrong shape or out of bounds.
 */
export function normalizeValidationSettings(value: unknown): ResumeValidationSettings | null {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
    const { disabled, maxPages, maxFileSizeKb } = value as Record<string, unknown>
    const settings = { ...DEFAULT_VALIDATION_SETTINGS }
    if (disabled !== undefined) {
        if (!Array.isArray(disabled) || !disabled.every((d) => typeof d === 'string')) return null
        settings.disabled = VALIDATION_CHECKS.map((c) => c.id).filter((id) => disabled.includes(id))
    }
    if (maxPages !== undefined) {
        if (typeof maxPages !== 'number' || !isValidPageLimit(maxPages)) return null
        settings.maxPages = maxPages
    }
    if (maxFileSizeKb !== undefined) {
        if (typeof maxFileSizeKb !== 'number' || !isValidFileSizeLimit(maxFileSizeKb)) return null
        settings.maxFileSizeKb = maxFileSizeKb
    }
    return settings
}

/** What a write changes in the resume checks: only the checks and limits it names (sc-729). */
export type ResumeValidationChange = {
    /** On or off, by check. */
    checks?: Partial<Record<ValidationCheckId, boolean>>
    maxPages?: number
    maxFileSizeKb?: number
}

export type ResumeValidationPatch = ColumnPatch<ResumeValidationChange>

/** The patch for `change`. `disabled` is refused so the stored settings, or a spread of them, can't pass as one. */
export function resumeValidationPatch(
    change: ResumeValidationChange & { disabled?: never },
): ResumeValidationPatch {
    return asColumnPatch(change)
}

/** `settings` with `patch` laid over it, unchecked: main's writer normalizes the result. */
export function patchValidationSettings(
    settings: ResumeValidationSettings,
    patch: ResumeValidationChange,
): ResumeValidationSettings {
    const checks: Partial<Record<string, boolean>> = patch.checks ?? {}
    return {
        disabled: VALIDATION_CHECKS.map((c) => c.id).filter((id) =>
            checks[id] === undefined ? settings.disabled.includes(id) : !checks[id],
        ),
        maxPages: patch.maxPages ?? settings.maxPages,
        maxFileSizeKb: patch.maxFileSizeKb ?? settings.maxFileSizeKb,
    }
}

/** The front matter key that sets one document's page limit over the user's (sc-294). */
export const MAX_PAGES_KEY = 'max-pages'

/**
 * The settings with the document's own `max-pages` as the page limit, when its
 * front matter has a valid one; an invalid value falls back to the user's.
 */
export function documentValidationSettings(
    settings: ResumeValidationSettings,
    markdown: string,
): ResumeValidationSettings {
    const value = parseFrontMatter(markdown).data?.[MAX_PAGES_KEY]
    return typeof value === 'number' && isValidPageLimit(value)
        ? { ...settings, maxPages: value }
        : settings
}

/** The page limit the preview warns above; null with the check off. */
export function pageLimitOf(settings: ResumeValidationSettings): number | null {
    return settings.disabled.includes('pages') ? null : settings.maxPages
}

export type ValidationStatus = 'pass' | 'warn' | 'skipped'

export type ValidationResult = {
    id: ValidationCheckId
    label: string
    status: ValidationStatus
    message: string
    /** The entries or skills a warning is about. */
    details: string[]
}

export type ValidationInput = {
    kind: DocumentKind
    /** `template` is set in the front matter. */
    template: boolean
    pages: number
    bytes: number
    /** Null when the PDF couldn't be read. */
    pdf: PdfText | null
    markdown: string
    /** The linked application's listing skills; null when no application links the document. */
    keywords: string[] | null
    /** Families typst couldn't find, from the render that made the PDF (sc-426); null when unknown. */
    missingFonts: readonly MissingFont[] | null
}

/** `line` is the front matter line that names the family, when one does. */
export type MissingFont = { family: string; line: number | null }

/** The missing fonts a render's notices name, so the check reuses its read of typst's warnings. */
export const missingFontsIn = (
    notices: readonly RenderNotice[] | undefined,
): MissingFont[] | null =>
    notices ? notices.flatMap((n) => (n.font ? [{ family: n.font, line: n.line }] : [])) : null

type Outcome = { status: ValidationStatus; message: string; details?: string[] }
const pass = (message: string): Outcome => ({ status: 'pass', message })
const warn = (message: string, details: string[] = []): Outcome => ({
    status: 'warn',
    message,
    details,
})
const skipped = (message: string): Outcome => ({ status: 'skipped', message })

const V = 'shared.resumeValidation'

/** A counted message: `{count}` formatted, the choice picked by `n`. */
const counted = (key: MessageKey, n: number, params: Record<string, string> = {}) =>
    t(key, { ...params, count: formatNumber(n) }, n)

/** "22 KB", "1.4 MB". Fixed English: main also writes it into the AI chat's prompt. */
export function formatFileSize(bytes: number) {
    const kb = bytes / 1024
    if (kb < 1024) return `${Math.max(1, Math.round(kb))} KB`
    const mb = kb / 1024
    return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`
}

/** formatFileSize in the app's language, for the results the user reads. */
function fileSizeText(bytes: number) {
    const kb = bytes / 1024
    if (kb < 1024) return t(`${V}.kilobytes`, { size: formatNumber(Math.max(1, Math.round(kb))) })
    const mb = kb / 1024
    const digits = Number.isInteger(mb) ? 0 : 1
    const size = formatNumber(mb, { minimumFractionDigits: digits, maximumFractionDigits: digits })
    return t(`${V}.megabytes`, { size })
}

const needsText = () => skipped(t(`${V}.needsText`))

/** The enabled checks for the document's kind, in `VALIDATION_CHECKS` order. */
export function validateDocument(
    input: ValidationInput,
    settings: ResumeValidationSettings,
): ValidationResult[] {
    const text = input.pdf ? input.pdf.textItems.map((item) => item.text).join(' ') : ''
    const readable = /\p{L}/u.test(text)
    const parsed = readable && input.kind === 'resume' ? parseResume(input.pdf!.textItems) : null

    const run: Record<ValidationCheckId, () => Outcome> = {
        pages: () =>
            input.pages > settings.maxPages
                ? warn(
                      counted(`${V}.pagesOver`, input.pages, {
                          max: formatNumber(settings.maxPages),
                      }),
                  )
                : pass(counted(`${V}.pages`, input.pages)),
        fileSize: () =>
            input.bytes > settings.maxFileSizeKb * 1024
                ? warn(
                      t(`${V}.fileSizeOver`, {
                          size: fileSizeText(input.bytes),
                          limit: fileSizeText(settings.maxFileSizeKb * 1024),
                      }),
                  )
                : pass(fileSizeText(input.bytes)),
        text: () => checkText(input.pdf, text, readable),
        placeholders: () => (readable ? checkPlaceholders(text) : needsText()),
        contact: () => (parsed ? checkContact(parsed.resume) : needsText()),
        sections: () => (parsed ? checkSections(parsed.sections) : needsText()),
        dates: () => (parsed ? checkDates(parsed.resume) : needsText()),
        order: () => (parsed ? checkOrder(parsed.resume) : needsText()),
        keywords: () => (parsed ? checkKeywords(text, input.keywords) : needsText()),
        hidden: () => checkHidden(input.pdf?.images ?? 0, countTables(input.markdown)),
        fonts: () => checkFonts(input.missingFonts),
    }

    return VALIDATION_CHECKS.filter(
        (check) =>
            check.kinds.includes(input.kind) &&
            !(input.template && 'templates' in check && !check.templates) &&
            !settings.disabled.includes(check.id),
    ).map((check) => ({ id: check.id, label: check.label, details: [], ...run[check.id]() }))
}

export const validationIssues = (results: readonly ValidationResult[]) =>
    results.filter((r) => r.status === 'warn').length

/** Replacement and private use characters: glyphs with no text behind them. */
const UNREADABLE = /[�-]/g

function checkText(pdf: PdfText | null, text: string, readable: boolean): Outcome {
    if (!pdf) return warn(t(`${V}.textUnread`))
    if (!readable) return warn(t(`${V}.textNone`))
    const unreadable = text.match(UNREADABLE)?.length ?? 0
    if (unreadable) return warn(counted(`${V}.textUnreadable`, unreadable))
    return pass(counted(`${V}.wordsRead`, text.split(/\s+/).filter(Boolean).length))
}

/** Each set of missing contact fields as one phrase, since a translation joins them its own way. */
const CONTACT_MISSING: Record<string, MessageKey> = {
    name: `${V}.contactMissing.name`,
    email: `${V}.contactMissing.email`,
    phone: `${V}.contactMissing.phone`,
    'name,email': `${V}.contactMissing.nameEmail`,
    'name,phone': `${V}.contactMissing.namePhone`,
    'email,phone': `${V}.contactMissing.emailPhone`,
    'name,email,phone': `${V}.contactMissing.all`,
}

function checkContact({ profile }: Resume): Outcome {
    const missing = (['name', 'email', 'phone'] as const).filter((key) => !profile[key].trim())
    return missing.length
        ? warn(t(`${V}.contactWarn`, { fields: t(CONTACT_MISSING[missing.join(',')]!) }))
        : pass(t(`${V}.contactPass`))
}

function checkSections(sections: ResumeSectionToLines): Outcome {
    const names = Object.keys(sections).map((name) => name.toLowerCase())
    const has = (keywords: readonly string[]) =>
        names.some((name) => keywords.some((keyword) => name.includes(keyword)))
    const experience = has(WORK_EXPERIENCE_KEYWORDS_LOWERCASE)
    const education = has(['education'])
    if (experience && education) return pass(t(`${V}.sectionsPass`))
    const missing = !experience && !education ? 'both' : experience ? 'education' : 'experience'
    return warn(t(`${V}.sectionsMissing.${missing}`), [t(`${V}.sectionsHint`)])
}

type Entry = { label: string; date: string }

/** Jobs, then schools, each named as a warning can show it. */
function entriesOf(resume: Resume): { jobs: Entry[]; schools: Entry[] } {
    return {
        jobs: resume.workExperiences.map((job, i) => ({
            label: job.company.trim() || job.jobTitle.trim() || t(`${V}.jobN`, { n: i + 1 }),
            date: job.date,
        })),
        schools: resume.educations.map((school, i) => ({
            label:
                school.school.trim() || school.degree.trim() || t(`${V}.educationN`, { n: i + 1 }),
            date: school.date,
        })),
    }
}

function checkDates(resume: Resume): Outcome {
    const { jobs, schools } = entriesOf(resume)
    const entries = [...jobs, ...schools]
    if (!entries.length) return skipped(t(`${V}.datesNone`))
    const undated = entries.filter((entry) => !entry.date.trim())
    return undated.length
        ? warn(
              counted(`${V}.datesMissing`, undated.length),
              undated.map((entry) => entry.label),
          )
        : pass(t(`${V}.datesPass`))
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const SEASONS: Record<string, number> = { winter: 0, spring: 3, summer: 6, fall: 9, autumn: 9 }
const DATE_TOKEN = new RegExp(
    '\\b(present|current|now|today|ongoing)\\b|' +
        `(?:\\b(${MONTHS.join('|')})[a-z]*\\.?,?\\s+|\\b(${Object.keys(SEASONS).join('|')})\\s+|\\b(\\d{1,2})/)?` +
        '\\b((?:19|20)\\d{2})\\b',
    'gi',
)

/**
 * A date or range ("Jun 2019 – Dec 2021", "2017", "Fall 2020 - Present") as
 * months since year 0. A bare year starts in January and ends in December.
 */
export function parseDateRange(text: string): { start: number; end: number } | null {
    const points = [...text.matchAll(DATE_TOKEN)].map((match) => {
        const [, present, month, season, numeric, year] = match
        if (present) return { from: Infinity, to: Infinity }
        const base = Number(year) * 12
        const m = month
            ? MONTHS.indexOf(month.toLowerCase())
            : season
              ? SEASONS[season.toLowerCase()]!
              : numeric && Number(numeric) >= 1 && Number(numeric) <= 12
                ? Number(numeric) - 1
                : null
        return m === null ? { from: base, to: base + 11 } : { from: base + m, to: base + m }
    })
    const first = points[0]
    const last = points.at(-1)
    return first && last ? { start: first.from, end: last.to } : null
}

/** Each entry listed above a newer one, as "older is above newer". */
function outOfOrder(entries: Entry[]): { dated: number; pairs: string[] } {
    const dated = entries.flatMap((entry) => {
        const range = parseDateRange(entry.date)
        return range ? [{ label: entry.label, ...range }] : []
    })
    const pairs: string[] = []
    for (let i = 1; i < dated.length; i++) {
        const above = dated[i - 1]!
        const below = dated[i]!
        const newer =
            below.end > above.end || (below.end === above.end && below.start > above.start)
        if (newer) pairs.push(t(`${V}.orderPair`, { above: above.label, below: below.label }))
    }
    return { dated: dated.length, pairs }
}

function checkOrder(resume: Resume): Outcome {
    const { jobs, schools } = entriesOf(resume)
    const groups = [outOfOrder(jobs), outOfOrder(schools)]
    if (groups.every((g) => g.dated < 2)) return skipped(t(`${V}.orderNone`))
    const pairs = groups.flatMap((g) => g.pairs)
    return pairs.length
        ? warn(counted(`${V}.orderWarn`, pairs.length), pairs)
        : pass(t(`${V}.orderPass`))
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Whole-word, ignoring case, so "Go" isn't found in "Google" and "C++" still matches. */
export function mentions(text: string, keyword: string) {
    const words = keyword.trim().split(/\s+/).map(escapeRegExp).join('\\s+')
    return new RegExp(`(?<![\\p{L}\\p{N}])${words}(?![\\p{L}\\p{N}])`, 'iu').test(text)
}

/** Case-sensitive, so a sentence about a "company name" isn't taken for "Company Name". */
const PLACEHOLDER_PATTERNS = STARTER_PLACEHOLDERS.map((placeholder) => ({
    placeholder,
    pattern: new RegExp(
        `(?<![\\p{L}\\p{N}])${placeholder.split(' ').map(escapeRegExp).join('\\s+')}(?![\\p{L}\\p{N}])`,
        'gu',
    ),
})).sort((a, b) => b.placeholder.length - a.placeholder.length)

function checkPlaceholders(text: string): Outcome {
    // Longest first, each match blanked, so "you@example.com" isn't listed again as "example.com".
    let rest = text
    const found = new Set<string>()
    for (const { placeholder, pattern } of PLACEHOLDER_PATTERNS) {
        const next = rest.replace(pattern, ' ')
        if (next !== rest) found.add(placeholder)
        rest = next
    }
    const listed = STARTER_PLACEHOLDERS.filter((p) => found.has(p))
    return listed.length
        ? warn(counted(`${V}.placeholdersWarn`, listed.length), listed)
        : pass(t(`${V}.placeholdersPass`))
}

function checkKeywords(text: string, keywords: string[] | null): Outcome {
    if (keywords === null) return skipped(t(`${V}.keywordsUnlinked`))
    const skills = keywords.filter((k) => k.trim())
    if (!skills.length) return skipped(t(`${V}.keywordsNone`))
    const missing = skills.filter((skill) => !mentions(text, skill))
    const counts = { missing: formatNumber(missing.length), total: formatNumber(skills.length) }
    if (missing.length) {
        const which = skills.length === 1 ? 'only' : missing.length === 1 ? 'one' : 'many'
        return warn(t(`${V}.keywordsMissing.${which}`, counts), missing)
    }
    return pass(counted(`${V}.keywordsPass`, skills.length))
}

const PIPE_TABLE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?\s*$/
const GRID_TABLE = /^\s*\+(?:[-=:]+\+)+\s*$/
const SIMPLE_TABLE = /^\s*-{2,}(?:\s+-{2,})+\s*$/

/** Markdown tables below the front matter, and `#table(` in raw typst. */
export function countTables(markdown: string) {
    const lines = markdown.split(/\r?\n/).slice(frontMatterLines(markdown)?.end ?? 0)
    let tables = 0
    let inGrid = false
    for (const line of lines) {
        if (PIPE_TABLE.test(line) || SIMPLE_TABLE.test(line)) tables++
        // A grid table is a run of border lines and rows; count it once.
        const grid: boolean = GRID_TABLE.test(line) || (inGrid && /^\s*[|+]/.test(line))
        if (grid && !inGrid) tables++
        inGrid = grid
        tables += line.match(/#table\(/g)?.length ?? 0
    }
    return tables
}

function checkHidden(images: number, tables: number): Outcome {
    if (!images && !tables) return pass(t(`${V}.hiddenPass`))
    const params = {
        images: counted(`${V}.imageCount`, images),
        tables: counted(`${V}.tableCount`, tables),
    }
    const which = images && tables ? 'both' : images ? 'images' : 'tables'
    return warn(t(`${V}.hiddenWarn.${which}`, params))
}

function checkFonts(missing: readonly MissingFont[] | null): Outcome {
    // A PDF left from an earlier session has no render behind it to say.
    if (!missing) return skipped(t(`${V}.fontsUnknown`))
    if (!missing.length) return pass(t(`${V}.fontsPass`))
    const named = missing.map(({ family, line }) =>
        line === null
            ? t(`${V}.fontFamily`, { family })
            : t(`${V}.fontFamilyLine`, { family, line }),
    )
    // A shared template imported without its licensed font is the usual cause, so say how to fix it.
    return warn(counted(`${V}.fontsWarn`, missing.length), [...named, t(`${V}.fontsHint`)])
}
