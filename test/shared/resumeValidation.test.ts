// The resume checks (sc-368) on hand-built PDF text: their settings, which run
// for a kind, and each check's passed, warning and skipped messages.
import { describe, expect, it } from 'vitest'
import {
    DEFAULT_VALIDATION_SETTINGS,
    MAX_FILE_SIZE_LIMIT_KB,
    MAX_PAGE_LIMIT,
    VALIDATION_CHECKS,
    countTables,
    documentValidationSettings,
    formatFileSize,
    isValidFileSizeLimit,
    isValidPageLimit,
    mentions,
    missingFontsIn,
    normalizeValidationSettings,
    pageLimitOf,
    parseDateRange,
    validateDocument,
    validationIssues,
    type ResumeValidationSettings,
    type ValidationCheckId,
    type ValidationInput,
} from '../../src/shared/resumeValidation'
import {
    EDUCATION,
    HEADER,
    JUNIOR,
    RESUME_ROWS,
    SENIOR,
    bold,
    pdfText,
    type Row,
} from './helpers/resumeText'

const input = (overrides: Partial<ValidationInput> = {}): ValidationInput => ({
    kind: 'resume',
    template: false,
    pages: 1,
    bytes: 31485,
    pdf: pdfText(),
    markdown: '---\nname: Jane Doe\n---\n\n## Experience\n',
    keywords: null,
    missingFonts: [],
    ...overrides,
})

const settings = (overrides: Partial<ResumeValidationSettings> = {}) => ({
    ...DEFAULT_VALIDATION_SETTINGS,
    ...overrides,
})

function check(
    id: ValidationCheckId,
    overrides: Partial<ValidationInput> = {},
    using: ResumeValidationSettings = DEFAULT_VALIDATION_SETTINGS,
) {
    const result = validateDocument(input(overrides), using).find((r) => r.id === id)
    if (!result) throw new Error(`no ${id} result`)
    const { status, message, details } = result
    return { status, message, details }
}

const withRows = (rows: Row[]) => ({ pdf: pdfText(rows) })

describe('normalizeValidationSettings', () => {
    it('gives the defaults for an empty object', () => {
        expect(normalizeValidationSettings({})).toEqual(DEFAULT_VALIDATION_SETTINGS)
    })

    it('keeps valid values', () => {
        const value = { disabled: ['order'], maxPages: 2, maxFileSizeKb: 500 }
        expect(normalizeValidationSettings(value)).toEqual(value)
    })

    it('drops unknown and repeated check ids, in list order', () => {
        const value = { disabled: ['hidden', 'spelling', 'pages', 'hidden'] }
        expect(normalizeValidationSettings(value)?.disabled).toEqual(['pages', 'hidden'])
    })

    it.each([
        ['null', null],
        ['a list', []],
        ['a string', 'x'],
        ['disabled that is not a list', { disabled: 'pages' }],
        ['disabled holding a number', { disabled: [1] }],
        ['a page limit of 0', { maxPages: 0 }],
        ['a page limit over the maximum', { maxPages: MAX_PAGE_LIMIT + 1 }],
        ['a fractional page limit', { maxPages: 1.5 }],
        ['a page limit as text', { maxPages: '2' }],
        ['a size limit of 0', { maxFileSizeKb: 0 }],
        ['a size limit over the maximum', { maxFileSizeKb: MAX_FILE_SIZE_LIMIT_KB + 1 }],
    ])('is null for %s', (_label, value) => {
        expect(normalizeValidationSettings(value)).toBeNull()
    })

    it('does not share the default list', () => {
        normalizeValidationSettings({})!.maxPages = 9
        expect(DEFAULT_VALIDATION_SETTINGS.maxPages).toBe(1)
    })
})

describe('the limits', () => {
    it.each([1, '3', MAX_PAGE_LIMIT])('accepts a page limit of %j', (value) => {
        expect(isValidPageLimit(value)).toBe(true)
    })

    it.each([0, -1, 1.5, '', null, 'two', true, MAX_PAGE_LIMIT + 1])(
        'refuses a page limit of %j',
        (value) => {
            expect(isValidPageLimit(value)).toBe(false)
        },
    )

    it('bounds the size limit', () => {
        expect(isValidFileSizeLimit(MAX_FILE_SIZE_LIMIT_KB)).toBe(true)
        expect(isValidFileSizeLimit(MAX_FILE_SIZE_LIMIT_KB + 1)).toBe(false)
        expect(isValidFileSizeLimit(0)).toBe(false)
    })

    it('gives the page limit, or null with the check off', () => {
        expect(pageLimitOf(settings({ maxPages: 2 }))).toBe(2)
        expect(pageLimitOf(settings({ maxPages: 2, disabled: ['pages'] }))).toBeNull()
    })
})

describe("a document's own page limit (sc-294)", () => {
    const doc = (front: string) => `---\nkind: resume\n${front}\n---\n\n## Experience\n`

    it("takes max-pages from the front matter over the user's", () => {
        const got = documentValidationSettings(settings({ maxPages: 1 }), doc('max-pages: 2'))
        expect(got).toEqual(settings({ maxPages: 2 }))
    })

    it.each(['max-pages: 0', 'max-pages: 1.5', 'max-pages: 21', 'max-pages: two', '# none'])(
        "keeps the user's limit with %j",
        (front) => {
            expect(documentValidationSettings(settings({ maxPages: 3 }), doc(front)).maxPages).toBe(
                3,
            )
        },
    )

    it("keeps the user's limit with no front matter, or one that doesn't parse", () => {
        expect(documentValidationSettings(settings(), '## Experience\n').maxPages).toBe(1)
        expect(documentValidationSettings(settings(), doc('max-pages: [2')).maxPages).toBe(1)
    })
})

describe('formatFileSize', () => {
    it.each([
        [100, '1 KB'],
        [31485, '31 KB'],
        [1024 * 1024, '1 MB'],
        [1.4 * 1024 * 1024, '1.4 MB'],
    ])('writes %d bytes as %s', (bytes, text) => {
        expect(formatFileSize(bytes)).toBe(text)
    })
})

describe('which checks run', () => {
    const ids = (overrides: Partial<ValidationInput>, using = DEFAULT_VALIDATION_SETTINGS) =>
        validateDocument(input(overrides), using).map((r) => r.id)

    it('runs every check on a resume, in order', () => {
        expect(ids({})).toEqual(VALIDATION_CHECKS.map((c) => c.id))
    })

    it('runs only the file checks on a cover letter', () => {
        expect(ids({ kind: 'cover-letter' })).toEqual([
            'pages',
            'fileSize',
            'text',
            'placeholders',
            'hidden',
            'fonts',
        ])
    })

    it('leaves out placeholder text and listing skills on a template', () => {
        expect(ids({ template: true })).toEqual(
            VALIDATION_CHECKS.map((c) => c.id).filter(
                (id) => id !== 'placeholders' && id !== 'keywords',
            ),
        )
        expect(ids({ kind: 'cover-letter', template: true })).not.toContain('placeholders')
    })

    it('leaves out a check that is off', () => {
        const run = ids({}, settings({ disabled: ['contact', 'order'] }))
        expect(run).not.toContain('contact')
        expect(run).not.toContain('order')
        expect(run).toHaveLength(VALIDATION_CHECKS.length - 2)
    })

    it('labels each result and counts the warnings', () => {
        const results = validateDocument(input({ pages: 2, keywords: ['Rust'] }), settings())
        expect(results.find((r) => r.id === 'pages')?.label).toBe('Page count')
        expect(validationIssues(results)).toBe(2)
    })

    it('has no warnings for the sample resume', () => {
        expect(validationIssues(validateDocument(input(), settings()))).toBe(0)
    })
})

describe('page count', () => {
    it('passes at the limit', () => {
        expect(check('pages')).toEqual({ status: 'pass', message: '1 page', details: [] })
        expect(check('pages', { pages: 2 }, settings({ maxPages: 2 })).message).toBe('2 pages')
    })

    it('warns above the limit', () => {
        expect(check('pages', { pages: 3 })).toEqual({
            status: 'warn',
            message: '3 pages; the limit is 1.',
            details: [],
        })
    })
})

describe('file size', () => {
    it('passes with the size', () => {
        expect(check('fileSize')).toMatchObject({ status: 'pass', message: '31 KB' })
    })

    it('passes at exactly the limit and warns a byte over', () => {
        const limit = settings({ maxFileSizeKb: 10 })
        expect(check('fileSize', { bytes: 10 * 1024 }, limit).status).toBe('pass')
        expect(check('fileSize', { bytes: 10 * 1024 + 1 }, limit).status).toBe('warn')
    })

    it('warns with both sizes', () => {
        expect(check('fileSize', { bytes: 2 * 1024 * 1024 })).toMatchObject({
            status: 'warn',
            message: '2 MB; the limit is 1 MB.',
        })
    })
})

describe('readable text', () => {
    it('passes with the word count', () => {
        expect(check('text', withRows([['one two'], ['three']]))).toMatchObject({
            status: 'pass',
            message: '3 words read.',
        })
    })

    it('warns when the PDF could not be read', () => {
        expect(check('text', { pdf: null })).toMatchObject({
            status: 'warn',
            message: "The PDF's text couldn't be read.",
        })
    })

    it.each([
        ['no text', []],
        ['only digits and punctuation', [['123 | 456']]],
    ])('warns for a PDF with %s', (_label, rows) => {
        expect(check('text', withRows(rows as Row[]))).toMatchObject({
            status: 'warn',
            message: 'The PDF has no text a parser can read.',
        })
    })

    it('warns about characters with no text behind them', () => {
        const rows: Row[] = [['Jane  Doe �']]
        expect(check('text', withRows(rows)).message).toBe(
            "2 characters can't be read as text, such as icons or a font with no text behind it.",
        )
        expect(check('text', withRows([['Jane ']])).message).toMatch(/^1 character can't/)
    })

    it.each(['placeholders', 'contact', 'sections', 'dates', 'order', 'keywords'] as const)(
        'skips %s without readable text',
        (id) => {
            expect(check(id, { pdf: null, keywords: ['Go'] })).toEqual({
                status: 'skipped',
                message: "Needs the PDF's text.",
                details: [],
            })
        },
    )
})

describe('placeholder text', () => {
    it('passes with none of the starter text', () => {
        expect(check('placeholders')).toEqual({
            status: 'pass',
            message: 'No starter placeholders found.',
            details: [],
        })
    })

    it('lists each placeholder found, in list order, across lines', () => {
        const rows: Row[] = [
            [bold('Your Name')],
            ['you@example.com', '|', 'Denver, CO'],
            [bold('Job Title· Acme'), '2021'],
            ['•', 'Start each bullet with a'],
            ['verb and end it with a result'],
        ]
        expect(check('placeholders', withRows(rows))).toEqual({
            status: 'warn',
            message: '4 starter placeholders are still in the PDF.',
            details: ['Your Name', 'you@example.com', 'Job Title', 'Start each bullet with a verb'],
        })
    })

    it('lists example.com only where it is not part of the starter email', () => {
        const email = withRows([['you@example.com']])
        expect(check('placeholders', email).details).toEqual(['you@example.com'])
        const both = withRows([['you@example.com'], ['Site·example.com']])
        expect(check('placeholders', both).details).toEqual(['you@example.com', 'example.com'])
    })

    it('matches case and whole words', () => {
        const rows: Row[] = [['Write your name and the company name'], ['jane@myexample.com']]
        expect(check('placeholders', withRows(rows))).toMatchObject({
            status: 'pass',
        })
    })

    it('says "is" for one placeholder', () => {
        expect(check('placeholders', withRows([['City, ST']])).message).toBe(
            '1 starter placeholder is still in the PDF.',
        )
    })

    it('runs on a cover letter', () => {
        const rows: Row[] = [['Company Name'], ['100 Main Street']]
        expect(check('placeholders', { kind: 'cover-letter', ...withRows(rows) })).toMatchObject({
            status: 'warn',
            details: ['Company Name', '100 Main Street'],
        })
    })
})

describe('contact details', () => {
    it('passes with a name, email and phone', () => {
        expect(check('contact')).toMatchObject({
            status: 'pass',
            message: 'Name, email and phone found.',
        })
    })

    it('names the one a parser missed', () => {
        const rows: Row[] = [[bold('Jane Doe')], ['jane@janedoe.dev'], ...RESUME_ROWS.slice(2)]
        expect(check('contact', withRows(rows))).toMatchObject({
            status: 'warn',
            message: "A parser didn't find your phone.",
        })
    })

    it('joins several with "or"', () => {
        const rows: Row[] = [['Denver, CO'], ['Denver, CO'], ...RESUME_ROWS.slice(2)]
        expect(check('contact', withRows(rows)).message).toBe(
            "A parser didn't find your name, email or phone.",
        )
    })
})

describe('sections', () => {
    it('passes with experience and education', () => {
        expect(check('sections')).toMatchObject({
            status: 'pass',
            message: 'Experience and education found.',
        })
    })

    it('finds a heading by keyword when it is not bold uppercase', () => {
        const rows: Row[] = [...HEADER, ['Work Experience'], ...SENIOR, ['Education'], ['2017']]
        expect(check('sections', withRows(rows)).status).toBe('pass')
    })

    it('warns about a missing education section, with the hint', () => {
        const rows: Row[] = [...HEADER, [bold('EXPERIENCE')], ...SENIOR]
        expect(check('sections', withRows(rows))).toEqual({
            status: 'warn',
            message: "A parser didn't find an education section.",
            details: ['A section heading sits on its own line, like "Experience" or "Education".'],
        })
    })

    it('warns about a missing experience section', () => {
        expect(check('sections', withRows([...HEADER, ...EDUCATION])).message).toBe(
            "A parser didn't find an experience section.",
        )
    })

    it('warns about both', () => {
        expect(check('sections', withRows(HEADER)).message).toBe(
            "A parser didn't find an experience or education section.",
        )
    })
})

describe('entry dates', () => {
    it('passes when every job and school has one', () => {
        expect(check('dates')).toMatchObject({
            status: 'pass',
            message: 'Every job and school has a date.',
        })
    })

    it('lists an entry with no date', () => {
        const undated: Row[] = [[bold('Engineer at Initech')], JUNIOR[1]!]
        const rows: Row[] = [
            ...HEADER,
            [bold('EXPERIENCE')],
            ...SENIOR,
            'gap',
            ...undated,
            ...EDUCATION,
        ]
        expect(check('dates', withRows(rows))).toEqual({
            status: 'warn',
            message: '1 entry has no date a parser can find.',
            details: ['Engineer at Initech'],
        })
    })

    it('counts several, naming a school by its position', () => {
        const rows: Row[] = [
            ...HEADER,
            [bold('EXPERIENCE')],
            [bold('Senior Engineer at Acme')],
            SENIOR[1]!,
            [bold('EDUCATION')],
            [bold('B.S. Computer Science at University of Colorado')],
        ]
        expect(check('dates', withRows(rows))).toEqual({
            status: 'warn',
            message: '2 entries have no date a parser can find.',
            details: ['Senior Engineer at Acme', 'Education entry 1'],
        })
    })

    it('is skipped with no jobs or schools', () => {
        expect(check('dates', withRows(HEADER))).toMatchObject({
            status: 'skipped',
            message: 'No jobs or schools found.',
        })
    })
})

describe('parseDateRange', () => {
    const month = (year: number, m: number) => year * 12 + m - 1

    it.each([
        ['Jun 2019 – Dec 2021', month(2019, 6), month(2021, 12)],
        ['June 2019 - December 2021', month(2019, 6), month(2021, 12)],
        ['Sept. 2020 to Mar 2021', month(2020, 9), month(2021, 3)],
        ['03/2018 – 11/2019', month(2018, 3), month(2019, 11)],
        ['Fall 2020 – Spring 2021', month(2020, 10), month(2021, 4)],
        ['2017', month(2017, 1), month(2017, 12)],
        ['2015 – 2017', month(2015, 1), month(2017, 12)],
        ['May 2020', month(2020, 5), month(2020, 5)],
    ])('reads %s', (text, start, end) => {
        expect(parseDateRange(text)).toEqual({ start, end })
    })

    it.each(['Jan 2021 – Present', 'Jan 2021 - current', '2021 to Now'])(
        'reads %s as still going',
        (text) => {
            expect(parseDateRange(text)?.end).toBe(Infinity)
            expect(parseDateRange(text)?.start).toBeLessThan(Infinity)
        },
    )

    it.each(['', 'Remote', 'Room 2040b', '1850'])('is null for %j', (text) => {
        expect(parseDateRange(text)).toBeNull()
    })
})

describe('date order', () => {
    const jobs = (first: Row[], second: Row[]): Row[] => [
        ...HEADER,
        [bold('EXPERIENCE')],
        ...first,
        'gap',
        ...second,
        ...EDUCATION,
    ]

    it('passes newest first', () => {
        expect(check('order')).toMatchObject({ status: 'pass', message: 'Newest first.' })
    })

    it('warns about an older job above a newer one', () => {
        expect(check('order', withRows(jobs(JUNIOR, SENIOR)))).toEqual({
            status: 'warn',
            message: '1 entry is not newest first.',
            details: ['"Engineer at Initech" is above the newer "Senior Engineer at Acme".'],
        })
    })

    it('breaks a tie on the end date by the start date', () => {
        const earlier: Row[] = [[bold('Engineer at Initech'), 'Jun 2017 – Present'], JUNIOR[1]!]
        expect(check('order', withRows(jobs(earlier, SENIOR))).status).toBe('warn')
        expect(check('order', withRows(jobs(SENIOR, earlier))).status).toBe('pass')
    })

    it('ignores an entry with no date', () => {
        const undated: Row[] = [[bold('Engineer at Initech')], JUNIOR[1]!]
        const rows: Row[] = [
            ...HEADER,
            [bold('EXPERIENCE')],
            ...JUNIOR,
            'gap',
            ...undated,
            'gap',
            ...SENIOR,
            ...EDUCATION,
        ]
        expect(check('order', withRows(rows)).details).toEqual([
            '"Engineer at Initech" is above the newer "Senior Engineer at Acme".',
        ])
    })

    it('is skipped without two dated jobs or two dated schools', () => {
        const rows: Row[] = [...HEADER, [bold('EXPERIENCE')], ...SENIOR, ...EDUCATION]
        expect(check('order', withRows(rows))).toMatchObject({
            status: 'skipped',
            message: 'Needs two dated jobs, or two dated schools.',
        })
    })
})

describe('mentions', () => {
    it.each([
        ['Built services in Go and Rust', 'Go'],
        ['built services in go', 'Go'],
        ['Shipped C++, C# and .NET code', 'C++'],
        ['Shipped C++, C# and .NET code', 'C#'],
        ['Shipped C++, C# and .NET code', '.NET'],
        ['Used machine  learning daily', 'Machine Learning'],
        ['(PostgreSQL)', 'PostgreSQL'],
        ['Go', 'Go'],
    ])('finds in %j the skill %j', (text, skill) => {
        expect(mentions(text, skill)).toBe(true)
    })

    it.each([
        ['Worked at Google', 'Go'],
        ['JavaScript everywhere', 'Java'],
        ['Golang', 'Go'],
        ['', 'Go'],
    ])('does not find in %j the skill %j', (text, skill) => {
        expect(mentions(text, skill)).toBe(false)
    })
})

describe('listing skills', () => {
    it('is skipped with no linked application', () => {
        expect(check('keywords')).toMatchObject({
            status: 'skipped',
            message: 'Not linked to an application.',
        })
    })

    it.each([[[]], [['', '  ']]])('is skipped when the listing has no skills (%j)', (keywords) => {
        expect(check('keywords', { keywords })).toMatchObject({
            status: 'skipped',
            message: "The application's listing has no skills.",
        })
    })

    it('passes when every skill is in the resume', () => {
        expect(check('keywords', { keywords: ['Go', 'kafka'] })).toMatchObject({
            status: 'pass',
            message: 'All 2 listing skills are in the resume.',
        })
        expect(check('keywords', { keywords: ['Go'] }).message).toBe(
            'The listing skill is in the resume.',
        )
    })

    it('lists the skills that are missing', () => {
        expect(check('keywords', { keywords: ['Go', 'Rust', 'C++'] })).toEqual({
            status: 'warn',
            message: "2 of 3 listing skills aren't in the resume.",
            details: ['Rust', 'C++'],
        })
        expect(check('keywords', { keywords: ['Rust'] }).message).toBe(
            "1 of 1 listing skill isn't in the resume.",
        )
    })
})

describe('countTables', () => {
    it.each([
        ['a pipe table', '| a | b |\n|---|---|\n| 1 | 2 |', 1],
        ['a pipe table without outer pipes', 'a | b\n:-- | --:\n1 | 2', 1],
        ['two pipe tables', '| a | b |\n|---|---|\n\ntext\n\n| c | d |\n|---|---|', 2],
        ['a grid table', '+---+---+\n| a | b |\n+===+===+\n| 1 | 2 |\n+---+---+', 1],
        ['a simple table', 'a    b\n---  ---\n1    2', 1],
        ['raw typst tables', '```{=typst}\n#table(columns: 2)[a][b]\n#table()[c]\n```', 2],
        ['an entry heading', '### Engineer | Acme | Remote | 2021', 0],
        ['a rule and a list', '---\n\n- one\n- two', 0],
        ['prose', 'Nothing here', 0],
    ])('counts %s', (_label, markdown, count) => {
        expect(countTables(markdown)).toBe(count)
    })

    it('ignores the front matter', () => {
        const markdown = '---\nname: Jane\nnote: "a | b"\n---\n\n## Skills\n'
        expect(countTables(markdown)).toBe(0)
    })
})

describe('images and tables', () => {
    const table = '## Skills\n\n| a | b |\n|---|---|\n| 1 | 2 |\n'

    it('passes with neither', () => {
        expect(check('hidden')).toMatchObject({ status: 'pass', message: 'No images or tables.' })
    })

    it('warns about images', () => {
        expect(check('hidden', { pdf: pdfText(RESUME_ROWS, 2) })).toMatchObject({
            status: 'warn',
            message: "2 images. Parsers can't read text inside an image.",
        })
    })

    it('warns about tables', () => {
        expect(check('hidden', { markdown: table }).message).toBe(
            '1 table. Parsers often read a table out of order.',
        )
    })

    it('warns about both', () => {
        expect(check('hidden', { pdf: pdfText(RESUME_ROWS, 1), markdown: table }).message).toBe(
            "1 image and 1 table. Parsers can't read text inside an image and often read a table out of order.",
        )
    })

    it('still counts tables when the PDF could not be read', () => {
        expect(check('hidden', { pdf: null, markdown: table }).status).toBe('warn')
    })
})

describe('fonts (sc-426)', () => {
    const HINT = 'Add the font with “Add font…” on the Style tab, or pick another one.'

    it('passes when every font was found', () => {
        expect(check('fonts')).toEqual({
            status: 'pass',
            message: 'Every font is available.',
            details: [],
        })
    })

    it('names each missing family, with its front matter line when it has one, and how to fix it', () => {
        const missingFonts = [
            { family: 'Garamond Premier', line: 5 },
            { family: 'futura', line: null },
        ]
        expect(check('fonts', { missingFonts })).toEqual({
            status: 'warn',
            message: "2 fonts aren't available, so the PDF uses a fallback.",
            details: ['“Garamond Premier” (line 5)', '“futura”', HINT],
        })
    })

    it('runs on a template, where a shared one missing its font shows', () => {
        const result = check('fonts', { template: true, missingFonts: [{ family: 'x', line: 4 }] })
        expect(result.message).toBe("1 font isn't available, so the PDF uses a fallback.")
    })

    it("reads the missing fonts from a render's notices", () => {
        expect(
            missingFontsIn([
                { message: 'Font “Inter” isn’t available', line: 4, font: 'Inter' },
                { message: 'something else', line: null },
            ]),
        ).toEqual([{ family: 'Inter', line: 4 }])
        expect(missingFontsIn(undefined)).toBeNull()
    })

    it('is skipped when no render says, as for a PDF an earlier session left', () => {
        expect(check('fonts', { missingFonts: null })).toMatchObject({
            status: 'skipped',
            message: 'Render again to check the fonts.',
        })
    })
})
