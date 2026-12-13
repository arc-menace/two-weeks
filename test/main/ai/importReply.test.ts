// The AI import replies are untrusted: what doesn't fit the sheet, the fields or
// the user's options is dropped, and only an unreadable block is an error.
import { describe, expect, it } from 'vitest'
import {
    parseMappingReply,
    parseRewriteReply,
    REWRITE_MAPPING,
} from '../../../src/main/ai/importReply'
import { IMPORT_FIELDS } from '../../../src/shared/applicationImport'

const OPTIONS = [
    { id: 'opt-applied', status: 'Applied' },
    { id: 'opt-interview', status: 'Interview' },
]

const mappingBlock = (value: unknown) =>
    `Here you go.\n<import_mapping>\n${JSON.stringify(value)}\n</import_mapping>`

describe('parseMappingReply', () => {
    it('reads columns and statuses', () => {
        const parsed = parseMappingReply(
            mappingBlock({
                columns: { '0': 'company', '1': 'jobTitle', '3': 'status' },
                statuses: { 'Phone Screen': 'interview', 'Ghosted?': null },
            }),
            4,
            OPTIONS,
        )
        expect(parsed).toEqual({
            value: {
                mapping: { company: 0, jobTitle: 1, status: 3 },
                statuses: {
                    'phone screen': { action: 'option', optionId: 'opt-interview' },
                    'ghosted?': { action: 'create' },
                },
            },
        })
    })

    it('reads a block inside a code fence', () => {
        const reply =
            '<import_mapping>\n```json\n{"columns":{"0":"jobTitle"}}\n```\n</import_mapping>'
        expect(parseMappingReply(reply, 1, OPTIONS)).toEqual({
            value: { mapping: { jobTitle: 0 }, statuses: {} },
        })
    })

    it('drops unknown fields, columns outside the sheet and unknown options', () => {
        const parsed = parseMappingReply(
            mappingBlock({
                columns: {
                    '0': 'jobTitle',
                    '1': 'salaryBand',
                    '2': 'company',
                    '7': 'notes',
                    x: 'url',
                },
                statuses: { Offer: 'Offer received', Applied: 42, Waiting: 'Applied' },
            }),
            3,
            OPTIONS,
        )
        expect(parsed).toEqual({
            value: {
                mapping: { jobTitle: 0, company: 2 },
                statuses: { waiting: { action: 'option', optionId: 'opt-applied' } },
            },
        })
    })

    it('keeps the first column for a field named twice', () => {
        const parsed = parseMappingReply(
            mappingBlock({ columns: { '0': 'jobTitle', '1': 'jobTitle' } }),
            2,
            OPTIONS,
        )
        expect(parsed).toEqual({ value: { mapping: { jobTitle: 0 }, statuses: {} } })
    })

    it.each([
        ['no block', 'I think column A is the title.', 'no <import_mapping> block'],
        ['no closing tag', '<import_mapping>{"columns":{}}', 'no closing'],
        ['invalid JSON', '<import_mapping>{columns: }</import_mapping>', 'not valid JSON'],
        ['an array', '<import_mapping>[]</import_mapping>', 'must be a JSON object'],
        ['no columns', '<import_mapping>{"statuses":{}}</import_mapping>', 'no "columns"'],
    ])('reports %s as an error', (_, reply, message) => {
        const parsed = parseMappingReply(reply, 3, OPTIONS)
        expect('error' in parsed && parsed.error).toContain(message)
    })
})

const rowsBlock = (value: unknown) => `<import_rows>${JSON.stringify(value)}</import_rows>`

const BATCH = [
    { row: 4, cells: ['Acme - SWE', '2026-05-03', 'A very long note'] },
    { row: 5, cells: ['Totals', null, null] },
    { row: 6, cells: ['Globex - PM', 'last week', null] },
]

const field = (cells: unknown[], key: (typeof IMPORT_FIELDS)[number]['key']) =>
    cells[REWRITE_MAPPING[key]!]

describe('parseRewriteReply', () => {
    it('turns each object into cells in field order, copying `{ column }` cells', () => {
        const parsed = parseRewriteReply(
            rowsBlock([
                { row: 4, jobTitle: 'SWE', company: 'Acme', notes: { column: 2 }, extra: 'x' },
                { row: 5, skip: true },
                { row: 6, jobTitle: ' PM ', company: 'Globex', pay: 120000, url: null },
            ]),
            BATCH,
        )
        if (!('value' in parsed)) throw new Error(parsed.error)
        const [first, second, third] = parsed.value
        expect(first!.error).toBeNull()
        expect(first!.cells).toHaveLength(IMPORT_FIELDS.length)
        expect(field(first!.cells, 'jobTitle')).toBe('SWE')
        expect(field(first!.cells, 'notes')).toBe('A very long note')
        expect(field(first!.cells, 'url')).toBeNull()
        expect(second).toEqual({
            row: 5,
            cells: [],
            error: { key: 'errors.ai.importReply.notApplication' },
        })
        expect(field(third!.cells, 'jobTitle')).toBe('PM')
        expect(field(third!.cells, 'pay')).toBe('120000')
    })

    it('marks rows the reply left out, and ignores rows that were never sent', () => {
        const parsed = parseRewriteReply(
            rowsBlock([
                { row: 4, jobTitle: 'SWE' },
                { row: 99, jobTitle: 'Invented' },
            ]),
            BATCH,
        )
        if (!('value' in parsed)) throw new Error(parsed.error)
        expect(parsed.value.map((r) => [r.row, r.error])).toEqual([
            [4, null],
            [5, { key: 'errors.ai.importReply.rowLeftOut' }],
            [6, { key: 'errors.ai.importReply.rowLeftOut' }],
        ])
    })

    it.each([
        ['no block', 'Sure!', 'no <import_rows> block'],
        ['an object', '<import_rows>{"row":4}</import_rows>', 'must be a JSON array'],
        ['no known rows', rowsBlock([{ row: 1, jobTitle: 'x' }]), 'None of the objects'],
    ])('reports %s as an error', (_, reply, message) => {
        const parsed = parseRewriteReply(reply, BATCH)
        expect('error' in parsed && parsed.error).toContain(message)
    })
})
