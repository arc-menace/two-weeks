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
