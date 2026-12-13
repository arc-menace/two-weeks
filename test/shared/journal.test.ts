// The journal's pure rules: yyyy-mm months (never Dates, so a timezone cannot
// move "March" to February), their ordering and display, and the shape checks
// for the tag and key-metric JSON columns. The handlers lean on these for
// validation, so a loose check here lets bad rows into the database.
import { describe, expect, it } from 'vitest'
import {
    journalEntryTypePresets,
    compareCertifications,
    compareEducation,
    compareMonths,
    compareWorkExperiences,
    formatCertificationDates,
    formatMonth,
    formatMonthRange,
    isValidMonth,
    monthOf,
    normalizeKeyMetrics,
    normalizeTags,
} from '../../src/shared/journal'

describe('isValidMonth', () => {
    it.each(['2024-01', '2024-09', '2024-10', '2024-12', '0001-01', '9999-12'])(
        'accepts %s',
        (value) => {
            expect(isValidMonth(value)).toBe(true)
        },
    )

    it.each([
        '',
        '2024-00',
        '2024-13',
        '2024-1',
        '2024-001',
        '24-01',
        '20244-01',
        '2024/01',
        '2024-01-01',
        ' 2024-01',
        '2024-01 ',
        '2024-01\n',
        '2024-1a',
        'yyyy-mm',
        'March 2024',
    ])('rejects %j', (value) => {
        expect(isValidMonth(value)).toBe(false)
    })
})

describe('formatMonth', () => {
    it.each([
        ['2024-01', 'Jan 2024'],
        ['2024-02', 'Feb 2024'],
        ['2024-03', 'Mar 2024'],
        ['2024-04', 'Apr 2024'],
        ['2024-05', 'May 2024'],
        ['2024-06', 'Jun 2024'],
        ['2024-07', 'Jul 2024'],
        ['2024-08', 'Aug 2024'],
        ['2024-09', 'Sep 2024'],
        ['2024-10', 'Oct 2024'],
        ['2024-11', 'Nov 2024'],
        ['2024-12', 'Dec 2024'],
    ])('writes %s as %s', (value, expected) => {
        expect(formatMonth(value)).toBe(expected)
    })

    it.each(['', '2024-13', 'March 2024', '2024-3'])('returns malformed %j as it came', (value) => {
        expect(formatMonth(value)).toBe(value)
    })
})

describe('formatMonthRange', () => {
    it.each([
        ['both ends', '2022-03', '2024-06', false, 'Mar 2022 – Jun 2024'],
        ['both ends, open-ended flag set', '2022-03', '2024-06', true, 'Mar 2022 – Jun 2024'],
        ['the same month at both ends', '2024-06', '2024-06', false, 'Jun 2024'],
        ['a start only, as a single month', '2024-06', null, false, 'Jun 2024'],
        ['a start only, still in the role', '2022-03', null, true, 'Mar 2022 – Present'],
        ['an end only', null, '2024-06', false, 'Jun 2024'],
        ['an end only, open-ended flag set', null, '2024-06', true, 'Jun 2024'],
        ['neither end', null, null, false, ''],
        ['neither end, open-ended flag set', null, null, true, 'Present'],
    ])('writes %s', (_label, start, end, openEndedIsCurrent, expected) => {
        expect(formatMonthRange(start, end, openEndedIsCurrent)).toBe(expected)
    })

    it('treats the open-ended flag as off by default', () => {
        expect(formatMonthRange('2022-03', null)).toBe('Mar 2022')
    })
})

describe('compareMonths', () => {
    it.each([
        ['an earlier month first', '2024-01', '2024-02', -1],
        ['a later month second', '2024-02', '2024-01', 1],
        ['an earlier year first', '2023-12', '2024-01', -1],
        ['equal months as equal', '2024-05', '2024-05', 0],
        ['two nulls as equal', null, null, 0],
        ['null after a month', null, '2024-05', 1],
        ['a month before null', '2024-05', null, -1],
    ])('puts %s', (_label, a, b, sign) => {
        expect(Math.sign(compareMonths(a, b))).toBe(sign)
    })

    it('sorts a list ascending with nulls last', () => {
        const months = ['2024-05', null, '2023-12', '2024-01', null]
        expect([...months].sort(compareMonths)).toEqual([
            '2023-12',
            '2024-01',
            '2024-05',
            null,
            null,
        ])
    })
})

describe('compareEducation', () => {
    const school = (
        name: string,
        startMonth: string | null,
        endMonth: string | null,
        graduated = true,
    ) => ({ name, startMonth, endMonth, graduated })
    const order = (schools: ReturnType<typeof school>[]) =>
        [...schools].sort(compareEducation).map((s) => s.name)

    it('does not put one left with no end month among those in progress', () => {
        const schools = [
            school('left', '2013-08', null, false),
            school('ended', '2014-08', '2018-05'),
            school('current', '2024-01', null),
        ]
        expect(order(schools)).toEqual(['current', 'ended', 'left'])
    })

    it('still puts undated ones last', () => {
        const schools = [
            school('undated', null, null, false),
            school('left', '2013-08', null, false),
        ]
        expect(order(schools)).toEqual(['left', 'undated'])
    })
})

describe('compareWorkExperiences', () => {
    const job = (name: string, startMonth: string | null, endMonth: string | null) => ({
        name,
        startMonth,
        endMonth,
    })
    const order = (jobs: ReturnType<typeof job>[]) =>
        [...jobs].sort(compareWorkExperiences).map((j) => j.name)

    it('puts current roles before ended ones', () => {
        const jobs = [job('ended', '2022-01', '2024-01'), job('current', '2019-01', null)]
        expect(order(jobs)).toEqual(['current', 'ended'])
    })

    it('orders ended roles by end month, latest first', () => {
        const jobs = [
            job('old', '2015-01', '2018-01'),
            job('new', '2019-01', '2023-06'),
            job('mid', '2018-02', '2020-01'),
        ]
        expect(order(jobs)).toEqual(['new', 'mid', 'old'])
    })

    it('breaks an end-month tie by start month, latest first', () => {
        const jobs = [job('long', '2018-01', '2022-01'), job('short', '2021-06', '2022-01')]
        expect(order(jobs)).toEqual(['short', 'long'])
    })

    it('orders current roles by start month, latest first', () => {
        const jobs = [job('first', '2018-01', null), job('second', '2021-01', null)]
        expect(order(jobs)).toEqual(['second', 'first'])
    })

    it('puts a role with no dates last, not first as if it were current', () => {
        const jobs = [
            job('undated', null, null),
            job('ended', '2020-01', '2021-01'),
            job('current', '2022-01', null),
        ]
        expect(order(jobs)).toEqual(['current', 'ended', 'undated'])
    })

    it('ranks a role with only an end month among the ended ones', () => {
        const jobs = [job('endOnly', null, '2023-01'), job('ended', '2019-01', '2021-01')]
        expect(order(jobs)).toEqual(['endOnly', 'ended'])
    })

    it('treats identical roles as equal', () => {
        expect(compareWorkExperiences(job('a', '2020-01', null), job('b', '2020-01', null))).toBe(0)
        expect(compareWorkExperiences(job('a', null, null), job('b', null, null))).toBe(0)
    })
})

describe('normalizeTags', () => {
    it('trims each tag', () => {
        expect(normalizeTags(['  react ', '\tts\n'])).toEqual(['react', 'ts'])
    })

    it('drops blank tags', () => {
        expect(normalizeTags(['a', '', '   ', 'b'])).toEqual(['a', 'b'])
    })

    it('drops later duplicates ignoring case, keeping the first spelling', () => {
        expect(normalizeTags(['React', 'react', ' REACT ', 'Vue'])).toEqual(['React', 'Vue'])
    })

    it('keeps the order given', () => {
        expect(normalizeTags(['c', 'a', 'b'])).toEqual(['c', 'a', 'b'])
    })

    it('treats an empty list as valid', () => {
        expect(normalizeTags([])).toEqual([])
    })

    it('does not merge tags that differ in more than case', () => {
        expect(normalizeTags(['node', 'node.js'])).toEqual(['node', 'node.js'])
    })

    it.each([
        ['null', null],
        ['undefined', undefined],
        ['a string', 'react'],
        ['an object', { 0: 'react' }],
        ['a list holding a number', ['a', 1]],
        ['a list holding null', ['a', null]],
        ['a list holding a nested list', [['a']]],
    ])('rejects %s', (_label, value) => {
        expect(normalizeTags(value)).toBeNull()
    })
})

describe('normalizeKeyMetrics', () => {
    it('trims both fields', () => {
        expect(normalizeKeyMetrics([{ value: ' 40% ', label: '\tfaster builds ' }])).toEqual([
            { value: '40%', label: 'faster builds' },
        ])
    })

    it('drops rows that are blank on both sides', () => {
        const rows = [
            { value: '', label: '' },
            { value: '  ', label: '\n' },
            { value: '3x', label: 'throughput' },
        ]
        expect(normalizeKeyMetrics(rows)).toEqual([{ value: '3x', label: 'throughput' }])
    })

    it('keeps a row with only one side filled in', () => {
        expect(
            normalizeKeyMetrics([
                { value: '3x', label: '' },
                { value: '', label: 'throughput' },
            ]),
        ).toEqual([
            { value: '3x', label: '' },
            { value: '', label: 'throughput' },
        ])
    })

    it('keeps the order given and ignores extra fields', () => {
        const rows = [
            { value: 'b', label: '2', extra: true },
            { value: 'a', label: '1' },
        ]
        expect(normalizeKeyMetrics(rows)).toEqual([
            { value: 'b', label: '2' },
            { value: 'a', label: '1' },
        ])
    })

    it('treats an empty list as valid', () => {
        expect(normalizeKeyMetrics([])).toEqual([])
    })

    it.each([
        ['null', null],
        ['undefined', undefined],
        ['a string', 'metrics'],
        ['an object', { value: 'a', label: 'b' }],
        ['a null row', [null]],
        ['a string row', ['3x']],
        ['a number row', [3]],
        ['a row without a label', [{ value: '3x' }]],
        ['a row without a value', [{ label: 'x' }]],
        ['a row with a numeric value', [{ value: 3, label: 'x' }]],
        ['a row with a null label', [{ value: '3x', label: null }]],
        ['an array row', [['3x', 'x']]],
        [
            'a good row followed by a bad one',
            [
                { value: 'a', label: 'b' },
                { value: 1, label: 'b' },
            ],
        ],
    ])('rejects %s', (_label, value) => {
        expect(normalizeKeyMetrics(value)).toBeNull()
    })
})

describe('journalEntryTypePresets', () => {
    it('lists each preset once', () => {
        const presets = journalEntryTypePresets()
        expect(new Set(presets).size).toBe(presets.length)
    })
})

describe('monthOf', () => {
    it('reads the local month, zero-padded', () => {
        expect(monthOf(new Date(2026, 0, 31, 23, 59))).toBe('2026-01')
        expect(monthOf(new Date(2026, 11, 1))).toBe('2026-12')
    })
})

describe('formatCertificationDates', () => {
    it.each([
        ['2024-02', '2027-02', 'Issued Feb 2024 · Expires Feb 2027'],
        ['2020-06', '2023-06', 'Issued Jun 2020 · Expired Jun 2023'],
        ['2024-02', null, 'Issued Feb 2024'],
        [null, '2026-10', 'Expires Oct 2026'],
        [null, null, ''],
    ])('%s to %s reads %j in Oct 2026', (issued, expires, text) => {
        expect(formatCertificationDates(issued, expires, '2026-10')).toBe(text)
    })
})

describe('compareCertifications', () => {
    it('puts the newest issue first and undated last', () => {
        const months = [null, '2020-06', '2024-02', null, '2022-01']
        const sorted = months
            .map((issuedMonth) => ({ issuedMonth }))
            .sort(compareCertifications)
            .map((c) => c.issuedMonth)
        expect(sorted).toEqual(['2024-02', '2022-01', '2020-06', null, null])
    })
})
