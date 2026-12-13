import { describe, expect, it } from 'vitest'
import {
    assignColumn,
    defaultIncluded,
    fieldOfColumn,
    statusChoiceOf,
    statusChoiceValue,
} from '../../../src/drafts/importDraft'
import type { ImportPreviewRow } from '../../../src/shared/applicationImport'

describe('column mapping', () => {
    it('moves a field off the column that had it', () => {
        expect(assignColumn({ jobTitle: 0, company: 1 }, 2, 'jobTitle')).toEqual({
            company: 1,
            jobTitle: 2,
        })
    })

    it("replaces the column's field, or clears it with ''", () => {
        expect(assignColumn({ jobTitle: 0, company: 1 }, 1, 'location')).toEqual({
            jobTitle: 0,
            location: 1,
        })
        expect(assignColumn({ jobTitle: 0, company: 1 }, 1, '')).toEqual({ jobTitle: 0 })
    })

    it('reads which field a column fills', () => {
        expect(fieldOfColumn({ company: 3 }, 3)).toBe('company')
        expect(fieldOfColumn({ company: 3 }, 0)).toBe('')
    })
})

describe('status choices', () => {
    const value = { key: 'offer', value: 'Offer', count: 1, matchId: 'opt-1' }

    it('defaults to the matching option, else to creating one', () => {
        expect(statusChoiceValue(undefined, value)).toBe('option:opt-1')
        expect(statusChoiceValue(undefined, { ...value, matchId: null })).toBe('create')
    })

    it('round-trips through the select value', () => {
        for (const choice of [
            { action: 'option', optionId: 'opt-2' },
            { action: 'create' },
            { action: 'ignore' },
        ] as const) {
            expect(statusChoiceOf(statusChoiceValue(choice, value))).toEqual(choice)
        }
    })
})

it('starts with every row included except errors and duplicates', () => {
    const row = (n: number, extra: Partial<ImportPreviewRow> = {}): ImportPreviewRow => ({
        row: n,
        jobTitle: 'A',
        companyName: null,
        companyIsNew: false,
        url: null,
        dateApplied: null,
        status: null,
        location: null,
        pay: null,
        errors: [],
        warnings: [],
        duplicate: null,
        ...extra,
    })
    const included = defaultIncluded([
        row(2),
        row(3, { errors: [{ key: 'main.import.rows.noJobTitle' }] }),
        row(4, {
            duplicate: { key: 'main.import.applicationImport.sameAsRow', params: { row: 2 } },
        }),
        row(5, { warnings: [{ key: 'main.import.rows.payUnreadable' }] }),
    ])
    expect([...included]).toEqual([2, 5])
})
