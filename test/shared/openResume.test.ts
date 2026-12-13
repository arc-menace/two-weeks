// OpenResume's parser as ported (sc-368, src/shared/openResume): reading a pdf.js
// document into text items, and lines, sections and the resume from those.
import { describe, expect, it } from 'vitest'
import {
    parseResume,
    readPdf,
    type PdfDocumentLike,
    type TextItem,
} from '../../src/shared/openResume'
import { getBulletPointsFromLines } from '../../src/shared/openResume/extract-resume-from-sections/lib/bullet-points'
import { groupLinesIntoSections } from '../../src/shared/openResume/group-lines-into-sections'
import { groupTextItemsIntoLines } from '../../src/shared/openResume/group-text-items-into-lines'
import {
    EDUCATION,
    HEADER,
    JUNIOR,
    RESUME_ROWS,
    SENIOR,
    bold,
    textItems,
    type Row,
} from './helpers/resumeText'

type RawItem = {
    str: string
    transform: number[]
    width: number
    height: number
    fontName: string
    hasEOL: boolean
}

const raw = (str: string, x: number, y: number, extra: Partial<RawItem> = {}): RawItem => ({
    str,
    transform: [10, 0, 0, 10, x, y],
    width: str.length * 5,
    height: 10,
    fontName: 'g_d0_f1',
    hasEOL: false,
    ...extra,
})

/** A pdf.js document with these pages; fonts are looked up by loaded name. */
function fakePdf(
    pages: { items: unknown[]; ops?: number[] }[],
    fonts: Record<string, unknown> = {},
): PdfDocumentLike {
    return {
        numPages: pages.length,
        getPage: (n) =>
            Promise.resolve({
                getTextContent: () => Promise.resolve({ items: pages[n - 1]!.items }),
                getOperatorList: () => Promise.resolve({ fnArray: pages[n - 1]!.ops ?? [] }),
                commonObjs: {
                    get(id: string) {
                        if (!(id in fonts)) throw new Error(`${id} is not loaded`)
                        return fonts[id]
                    },
                },
                cleanup: () => true,
            }),
    }
}

const texts = (items: TextItem[]) => items.map((item) => item.text)
const lineTexts = (lines: TextItem[][]) => lines.map(texts)

describe('readPdf', () => {
    it('gives each item its position and size', async () => {
        const { textItems } = await readPdf(fakePdf([{ items: [raw('Jane', 72, 700)] }]), [])
        expect(textItems).toEqual([
            {
                text: 'Jane',
                x: 72,
                y: 700,
                width: 20,
                height: 10,
                fontName: 'g_d0_f1',
                hasEOL: true,
            },
        ])
    })

    it("uses the font's original name when pdf.js has it", async () => {
        const fonts = { g_d0_f1: { name: 'ABCDEF+Serif-Bold' }, g_d0_f2: {} }
        const items = [raw('Jane', 72, 700), raw('Doe', 100, 700, { fontName: 'g_d0_f2' })]
        const { textItems } = await readPdf(fakePdf([{ items }], fonts), [])
        expect(textItems.map((i) => i.fontName)).toEqual(['ABCDEF+Serif-Bold', 'g_d0_f2'])
    })

    it('ends a line where the next item is on another baseline', async () => {
        const items = [
            raw('Jane Doe', 200, 734, { height: 23 }),
            raw('jane@janedoe.dev', 120, 722),
            raw('(555) 010-0199', 215, 722),
        ]
        const { textItems } = await readPdf(fakePdf([{ items }]), [])
        expect(textItems.map((i) => i.hasEOL)).toEqual([true, false, true])
    })

    it('keeps items on one line through a small baseline shift', async () => {
        const items = [raw('x', 72, 700), raw('2', 78, 703, { height: 6 }), raw('y', 84, 700)]
        const { textItems } = await readPdf(fakePdf([{ items }]), [])
        expect(textItems.map((i) => i.hasEOL)).toEqual([false, false, true])
    })

    it("leaves pdf.js's own line ends alone", async () => {
        const items = [
            raw('one', 72, 700),
            raw('', 90, 700, { hasEOL: true, height: 0 }),
            raw('two', 72, 686),
        ]
        const { textItems } = await readPdf(fakePdf([{ items }]), [])
        expect(textItems.map((i) => [i.text, i.hasEOL])).toEqual([
            ['one', false],
            ['', true],
            ['two', true],
        ])
    })

    it('ends a line at the end of each page', async () => {
        const pdf = fakePdf([{ items: [raw('one', 72, 100)] }, { items: [raw('two', 72, 100)] }])
        const { textItems } = await readPdf(pdf, [])
        expect(textItems.map((i) => [i.text, i.hasEOL])).toEqual([
            ['one', true],
            ['two', true],
        ])
    })

    it('drops spaces that end no line, and marked content', async () => {
        const items = [
            raw('Jane', 72, 700),
            raw(' ', 92, 700, { height: 0 }),
            { type: 'beginMarkedContent' },
            raw('Doe', 97, 700),
        ]
        const { textItems } = await readPdf(fakePdf([{ items }]), [])
        expect(texts(textItems)).toEqual(['Jane', 'Doe'])
    })

    it('puts back a hyphen pdf.js reads with a soft hyphen', async () => {
        const { textItems } = await readPdf(fakePdf([{ items: [raw('on-­‐call', 72, 700)] }]), [])
        expect(texts(textItems)).toEqual(['on-call'])
    })

    it('counts the image operators it is given, across pages', async () => {
        const pdf = fakePdf([
            { items: [], ops: [1, 85, 2, 85] },
            { items: [], ops: [86, 3] },
        ])
        expect((await readPdf(pdf, [85, 86])).images).toBe(3)
        expect((await readPdf(pdf, [])).images).toBe(0)
    })
})

describe('groupTextItemsIntoLines', () => {
    it('splits on line ends', () => {
        const lines = groupTextItemsIntoLines(textItems([['a', 'b'], ['c']]))
        expect(lineTexts(lines)).toEqual([['a', 'b'], ['c']])
    })

    it('merges items closer than a typical character', () => {
        const items = textItems([['Senior Engin', 'right side']])
        // The second half of a word that pdf.js split, right after the first.
        items.splice(1, 0, {
            ...items[0]!,
            text: 'eer',
            x: items[0]!.x + items[0]!.width,
            width: 15,
            hasEOL: false,
        })
        const [line] = groupTextItemsIntoLines(items)
        expect(texts(line!)).toEqual(['Senior Engineer', 'right side'])
        expect(line![0]!.width).toBe(75)
    })

    it('puts back a space lost after a colon', () => {
        const items = textItems([['Languages:']])
        items[0]!.hasEOL = false
        items.push({
            ...items[0]!,
            text: 'Go',
            x: items[0]!.x + items[0]!.width,
            width: 10,
            hasEOL: true,
        })
        expect(lineTexts(groupTextItemsIntoLines(items))).toEqual([['Languages: Go']])
    })
})

describe('groupLinesIntoSections', () => {
    const sections = (rows: Row[]) =>
        Object.keys(groupLinesIntoSections(groupTextItemsIntoLines(textItems(rows))))

    it('starts a section at a bold uppercase line', () => {
        expect(sections(RESUME_ROWS)).toEqual(['profile', 'EXPERIENCE', 'EDUCATION'])
    })

    it('falls back to a short line with a section keyword', () => {
        const rows: Row[] = [...HEADER, ['Experience'], ...SENIOR, ['Skills & Projects'], ['Go']]
        expect(sections(rows)).toEqual(['profile', 'Experience', 'Skills & Projects'])
    })

    it('does not take the first two lines as a heading', () => {
        expect(sections([[bold('JANE DOE')], [bold('ENGINEER')], ['text']])).toEqual(['profile'])
    })

    it('does not take a line with several items, or a long keyword line', () => {
        const rows: Row[] = [
            ...HEADER,
            [bold('EXPERIENCE'), '2021'],
            ['My experience in three words'],
        ]
        expect(sections(rows)).toEqual(['profile'])
    })
})

describe('getBulletPointsFromLines', () => {
    const lines = (rows: Row[]) => groupTextItemsIntoLines(textItems(rows))

    it('splits on the bullet and joins a wrapped line', () => {
        const rows: Row[] = [['•', 'Led the move'], ['to streaming'], ['•', 'Mentored four']]
        expect(getBulletPointsFromLines(lines(rows))).toEqual([
            'Led the move to streaming',
            'Mentored four',
        ])
    })

    it('splits on the most common bullet, not the last one seen', () => {
        const rows: Row[] = [
            ['•', 'one'],
            ['•', 'two ○ aside'],
        ]
        expect(getBulletPointsFromLines(lines(rows))).toEqual(['one', 'two ○ aside'])
    })

    it('gives each line when there are no bullets', () => {
        expect(getBulletPointsFromLines(lines([['Go, Python'], ['Kafka']]))).toEqual([
            'Go, Python',
            'Kafka',
        ])
    })
})

describe('parseResume', () => {
    const { resume } = parseResume(textItems(RESUME_ROWS))

    it('reads the profile from the lines above the first section', () => {
        expect(resume.profile).toMatchObject({
            name: 'Jane Doe',
            email: 'jane@janedoe.dev',
            phone: '(555) 010-0199',
            location: 'Denver, CO',
        })
    })

    it('splits jobs on the wider gap, each with its date and bullets', () => {
        expect(resume.workExperiences).toEqual([
            {
                company: 'Senior Engineer at Acme',
                jobTitle: 'Senior Engineer at Acme',
                date: 'Jan 2021 – Present',
                descriptions: ['Led the move of card settlement to streaming with Go and Kafka'],
            },
            {
                company: 'Engineer at Initech',
                jobTitle: 'Engineer at Initech',
                date: 'Jun 2017 – Dec 2020',
                descriptions: ['Built the reporting API behind the customer dashboard'],
            },
        ])
    })

    it('reads a school and its date', () => {
        expect(resume.educations).toHaveLength(1)
        expect(resume.educations[0]!.date).toBe('2017')
    })

    it('splits jobs with no gap between them at the bold line', () => {
        const rows: Row[] = [...HEADER, [bold('EXPERIENCE')], ...SENIOR, ...JUNIOR, ...EDUCATION]
        expect(parseResume(textItems(rows)).resume.workExperiences).toHaveLength(2)
    })

    it('gives an empty resume for no text', () => {
        const empty = parseResume([]).resume
        expect(empty.profile.name).toBe('')
        expect(empty.workExperiences).toEqual([])
        expect(empty.educations).toEqual([])
    })
})
