// What an interview's save puts on top of rows that moved while it was open (sc-742).
import { describe, expect, it } from 'vitest'
import type {
    InterviewExperienceFields,
    InterviewWorkingCopy,
    InterviewWorkingEntry,
} from '../../src/shared/ai'
import { interviewJobFields, rebaseInterview } from '../../src/shared/interviewRebase'

type JobCopy = InterviewWorkingCopy<InterviewExperienceFields>

const job = (fields: Partial<InterviewExperienceFields> = {}): InterviewExperienceFields => ({
    title: 'Engineer',
    companyName: 'Acme',
    startMonth: '2020-01',
    endMonth: '2022-01',
    current: false,
    description: 'Imported text',
    tags: ['Go', 'Imported'],
    ...fields,
})
const entry = (fields: Partial<InterviewWorkingEntry> = {}) => ({
    ref: 'entry-1',
    id: 'e1',
    type: 'project',
    title: 'Billing',
    startMonth: null,
    endMonth: null,
    description: 'Imported',
    keyMetrics: [{ value: '10', label: 'teams' }],
    tags: [],
    ...fields,
})
const metrics = (...values: string[]) => values.map((value, i) => ({ value, label: `metric ${i}` }))
const copy = (subject = job(), entries: InterviewWorkingEntry[] = []): JobCopy => ({
    subject,
    entries,
})
const rebase = (mine: JobCopy, was: JobCopy | null, now: JobCopy) =>
    rebaseInterview(mine, was, { subject: now.subject, entries: now.entries as never })

describe('the job', () => {
    it('takes the row for fields the interview left alone, and keeps what it changed', () => {
        const now = job({ description: 'Before the import', companyName: 'Globex' })
        expect(rebase(copy(job({ title: 'Lead' })), copy(), copy(now)).subject).toEqual({
            ...now,
            title: 'Lead',
        })
    })

    it('adds and removes list items without bringing back one that is gone', () => {
        const mine = copy(job({ tags: ['Imported', 'Kafka'] })) // took out Go, added Kafka
        const now = copy(job({ tags: ['Go', 'Rust'] })) // the undo took out Imported, Rust is new
        expect(rebase(mine, copy(), now).subject.tags).toEqual(['Kafka', 'Rust'])
    })

    it('keeps the order the interview left a list in', () => {
        const was = copy(job({ tags: ['a', 'b', 'c'] }))
        const reordered = copy(job({ tags: ['c', 'a', 'b'] }))
        expect(rebase(reordered, was, was).subject.tags).toEqual(['c', 'a', 'b'])
    })

    it('moves the end month and "current" together', () => {
        const now = copy(job({ endMonth: null, current: true }))
        expect(rebase(copy(job({ endMonth: '2022-03' })), copy(), now).subject).toMatchObject({
            endMonth: '2022-03',
            current: false,
        })
        expect(rebase(copy(job({ title: 'Lead' })), copy(), now).subject).toMatchObject({
            endMonth: null,
            current: true,
        })
    })

    it('stands whole when where it started is not known', () => {
        const mine = copy(job({ title: 'Lead' }))
        expect(rebase(mine, null, copy(job({ description: null })))).toBe(mine)
    })
})

describe('a range the merge would turn around', () => {
    it("takes both of a job's months from the interview", () => {
        const mine = copy(job({ startMonth: '2021-06' })) // was 2020-01 to 2022-01
        const now = copy(job({ endMonth: '2020-12', title: 'Lead' }))
        expect(rebase(mine, copy(), now).subject).toMatchObject({
            title: 'Lead',
            startMonth: '2021-06',
            endMonth: '2022-01',
            current: false,
        })
    })

    it('does so for an education', () => {
        const school = (startMonth: string, endMonth: string) => ({
            subject: { school: 'MIT', startMonth, endMonth, graduated: true },
            entries: [],
        })
        const out = rebaseInterview(school('2018-09', '2019-06'), school('2014-09', '2019-06'), {
            subject: school('2014-09', '2018-06').subject,
            entries: [],
        })
        expect(out.subject).toMatchObject({ startMonth: '2018-09', endMonth: '2019-06' })
    })

    it('does so for a highlight', () => {
        const dated = (startMonth: string, endMonth: string) =>
            copy(job(), [entry({ startMonth, endMonth })])
        const out = rebase(
            dated('2020-01', '2020-03'),
            dated('2020-01', '2020-09'),
            dated('2020-06', '2020-09'),
        )
        expect(out.entries[0]).toMatchObject({ startMonth: '2020-01', endMonth: '2020-03' })
    })

    it('leaves a valid mix alone', () => {
        const mine = copy(job({ startMonth: '2021-06' }))
        const now = copy(job({ endMonth: '2021-12' }))
        expect(rebase(mine, copy(), now).subject).toMatchObject({
            startMonth: '2021-06',
            endMonth: '2021-12',
        })
    })
})

describe('a merged list', () => {
    /** Tags as words, metrics as "value label". */
    const tags = (list: string) => list.split(' ').filter(Boolean)
    const metricsOf = (list: string) =>
        list
            .split(',')
            .filter(Boolean)
            .map((m) => ({ value: m.trim().split(' ')[0]!, label: m.trim().split(' ')[1] ?? '' }))
    const mergedTags = (mine: string, was: string, now: string) =>
        rebase(
            copy(job({ tags: tags(mine) })),
            copy(job({ tags: tags(was) })),
            copy(job({ tags: tags(now) })),
        ).subject.tags.join(' ')
    const mergedMetrics = (mine: string, was: string, now: string) => {
        const held = (list: string) => copy(job(), [entry({ keyMetrics: metricsOf(list) })])
        return rebase(held(mine), held(was), held(now))
            .entries[0]!.keyMetrics.map((m) => `${m.value} ${m.label}`.trim())
            .join(', ')
    }

    it.each([
        // interview, start, now, merged
        ['a b c x', 'a b c', 'a b c', 'a b c x'],
        ['a x b c', 'a b c', 'a b c y', 'a x b c y'],
        ['a b c x', 'a b c', 'a y b c', 'a y b c x'],
        ['a x', 'a', 'a y', 'a x y'],
        ['a x', 'a', 'a x', 'a x'],
        ['b c', 'a b c', 'a b c y', 'b c y'],
        ['a b c x', 'a b c', 'b c', 'b c x'],
        ['c b a', 'a b c', 'a b c y', 'c b a y'],
        ['a b c x', 'a b c', 'c b a', 'c b a x'],
        ['x', '', 'y', 'x y'],
    ])('of tags: %j from %j onto %j is %j', (mine, was, now, out) => {
        expect(mergedTags(mine, was, now)).toBe(out)
    })

    it.each([
        // A metric added meanwhile under a label the interview holds.
        [
            '10 growth, 5 teams',
            '10 growth',
            '10 growth, 20 growth',
            '10 growth, 5 teams, 20 growth',
        ],
        ['12 growth', '10 growth', '10 growth, 20 growth', '12 growth, 20 growth'],
        // One changed meanwhile keeps its place.
        ['1 a, 2 b, 3 c', '1 a, 2 b', '9 a, 2 b', '9 a, 2 b, 3 c'],
        ['1 a, 5 b', '1 a, 2 b', '9 a, 2 b', '9 a, 5 b'],
        // Both changed it: the interview's.
        ['5 a, 2 b', '1 a, 2 b', '9 a, 2 b', '5 a, 2 b'],
        // Changed here, gone there: nothing typed is dropped.
        ['5 a, 2 b', '1 a, 2 b', '2 b', '5 a, 2 b'],
        ['2 b', '1 a, 2 b', '9 a, 2 b', '9 a, 2 b'],
        ['2 b', '1 a, 2 b', '1 a, 2 b, 3 c', '2 b, 3 c'],
        // The same label twice from the start.
        ['1 a, 7 a', '1 a, 2 a', '1 a, 2 a, 3 a', '1 a, 7 a, 3 a'],
        ['2 a, 4 c', '1 a, 2 a', '1 a, 2 a', '2 a, 4 c'],
        // No label to match by.
        ['12', '10', '10, 20', '12, 20'],
        ['1 a, 1 a', '1 a', '1 a', '1 a, 1 a'],
        // One side's edit comes to what the other added.
        ['2 a', '1 a', '1 a, 2 a', '2 a'],
        ['1 a, 2 a', '1 a', '2 a', '2 a'],
    ])('of metrics: %j from %j onto %j is %j', (mine, was, now, out) => {
        expect(mergedMetrics(mine, was, now)).toBe(out)
    })

    it('never loses an addition, repeats an item or reorders what neither side did', () => {
        const lists = [
            '',
            'a',
            'b',
            'a b',
            'b a',
            'a b c',
            'b c',
            'a x',
            'x a b',
            'a y b',
            'c y',
            'x y',
        ]
        for (const was of lists)
            for (const mine of lists)
                for (const now of lists) {
                    const out = tags(mergedTags(mine, was, now))
                    const [w, m, n] = [tags(was), tags(mine), tags(now)]
                    const name = `${mine} | ${was} | ${now} -> ${out.join(' ')}`
                    expect(new Set(out).size, name).toBe(out.length)
                    const expected = [...new Set([...w, ...m, ...n])].filter((x) =>
                        w.includes(x) ? m.includes(x) && n.includes(x) : true,
                    )
                    expect([...out].sort(), name).toEqual(expected.sort())
                    // With the two sides at odds over a pair, no order suits both.
                    const shared = m.filter((x) => n.includes(x))
                    const inNow = n.filter((x) => m.includes(x))
                    if (shared.join() !== inNow.join()) continue
                    for (const x of out)
                        for (const y of out) {
                            const both = [m, n].filter((l) => l.includes(x) && l.includes(y))
                            if (both.length && both.every((l) => l.indexOf(x) < l.indexOf(y)))
                                expect(out.indexOf(x), name).toBeLessThan(out.indexOf(y))
                        }
                }
    })
})

describe('its entries', () => {
    const was = copy(job(), [entry()])
    const row = entry({ description: 'Before the import', keyMetrics: [] })

    it('rebase by id, field by field', () => {
        const mine = copy(job(), [entry({ title: 'Billing v2', updated: true })])
        expect(rebase(mine, was, copy(job(), [row])).entries).toEqual([
            { ...row, title: 'Billing v2', updated: true },
        ])
    })

    it('keep new ones and marks for removal, and pass through one with no row', () => {
        const added = { ...entry({ ref: 'new-1', title: 'New' }), id: undefined }
        const removed = entry({ removal: { reason: 'Dup' } })
        const mine = copy(job(), [removed, added])
        expect(rebase(mine, was, copy(job(), [row])).entries).toEqual([
            { ...row, removal: { reason: 'Dup' } },
            added,
        ])
        expect(rebase(mine, was, copy()).entries).toEqual([removed, added])
    })

    it('keep an edited metric in its place, and once when both changed it', () => {
        const withMetrics = (...values: string[]) =>
            copy(job(), [entry({ keyMetrics: metrics(...values) })])
        const mine = withMetrics('12', '20', '30')
        const before = withMetrics('10', '20', '30')
        const saved = (now: JobCopy) => rebase(mine, before, now).entries[0]!.keyMetrics
        expect(saved(before)).toEqual(metrics('12', '20', '30'))
        expect(saved(withMetrics('9', '20', '30'))).toEqual(metrics('12', '20', '30'))
    })

    it('compare metrics whatever order their keys are in', () => {
        const flipped = entry({ keyMetrics: [{ label: 'teams', value: '10' }] })
        expect(
            rebase(copy(job(), [flipped]), was, copy(job(), [row])).entries[0]!.keyMetrics,
        ).toEqual([])
    })
})

it('reads a job with a start and no end as current', () => {
    const row = { ...job(), company: null, endMonth: null }
    expect(interviewJobFields(row)).toMatchObject({ companyName: null, current: true })
    expect(interviewJobFields({ ...row, startMonth: null }).current).toBe(false)
})
