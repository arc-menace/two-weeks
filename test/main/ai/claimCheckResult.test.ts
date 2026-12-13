// The claim check's reply parsers (sc-295). Both blocks are small, so anything
// wrong is an error to send back, never dropped. Claims find their line in the
// document; journal changes go by the journal's refs.
import { describe, expect, it } from 'vitest'
import {
    lineOfQuote,
    parseChangesReply,
    parseClaimsReply,
} from '../../../src/main/ai/claimCheckResult'
import { resumeJournalOf } from '../../../src/main/ai/resumeImportJournal'
import type { Company, JournalEntry, WorkExperience } from '../../../src/models'

const DOCUMENT = [
    '# Jane Doe',
    '',
    '## Experience',
    '',
    '- Led a team of 12 engineers on billing',
    '- Cut deploy time by “40%”',
].join('\n')

const claims = (body: unknown) => `<claims>${JSON.stringify(body)}</claims>`

function readClaims(body: unknown) {
    const parsed = parseClaimsReply(claims(body), DOCUMENT)
    if ('error' in parsed) throw new Error(parsed.error)
    return parsed.value
}

const claimError = (body: unknown) => {
    const parsed = parseClaimsReply(claims(body), DOCUMENT)
    return 'error' in parsed ? parsed.error : null
}

const flagged = (overrides: Record<string, unknown> = {}) => ({
    quote: 'Led a team of 12 engineers',
    verdict: 'overstated',
    reason: 'The journal says you mentored two.',
    question: 'How many did you lead?',
    ...overrides,
})

describe('parseClaimsReply', () => {
    it('reads each flagged claim with the line it is on', () => {
        expect(readClaims({ checked: 6, flagged: [flagged()] })).toEqual({
            checked: 6,
            claims: [
                {
                    quote: 'Led a team of 12 engineers',
                    line: 5,
                    verdict: 'overstated',
                    reason: 'The journal says you mentored two.',
                    question: 'How many did you lead?',
                },
            ],
        })
    })

    it('reads an empty list as nothing flagged', () => {
        expect(readClaims({ checked: 4, flagged: [] })).toEqual({ checked: 4, claims: [] })
    })

    it('takes a missing or blank question as none', () => {
        const { claims: read } = readClaims({
            checked: 2,
            flagged: [
                flagged({ question: undefined }),
                flagged({ quote: 'Cut deploy time', question: '  ' }),
            ],
        })
        expect(read.map((c) => c.question)).toEqual([null, null])
    })

    it('keeps a claim it cannot place, with no line', () => {
        const { claims: read } = readClaims({
            checked: 1,
            flagged: [flagged({ quote: 'Speaks fluent French' })],
        })
        expect(read[0]!.line).toBeNull()
    })

    it('drops a repeated claim', () => {
        const { claims: read } = readClaims({
            checked: 2,
            flagged: [flagged(), flagged({ quote: ' led a team of 12  engineers ' })],
        })
        expect(read).toHaveLength(1)
    })

    it('never counts fewer claims checked than it flagged', () => {
        expect(readClaims({ checked: 0, flagged: [flagged()] }).checked).toBe(1)
    })

    it.each([
        [{ flagged: [] }, '"checked" must be the number of claims you checked.'],
        [{ checked: -1, flagged: [] }, '"checked" must be the number of claims you checked.'],
        [{ checked: 1 }, '"flagged" must be a list.'],
        [{ checked: 1, flagged: ['x'] }, 'Flagged claim 1: must be a JSON object.'],
        [
            { checked: 1, flagged: [flagged({ quote: ' ' })] },
            'Flagged claim 1: "quote" must be the claim\'s text.',
        ],
        [
            { checked: 1, flagged: [flagged({ verdict: 'false' })] },
            'Flagged claim 1: "verdict" must be "unsupported" or "overstated".',
        ],
        [
            { checked: 1, flagged: [flagged({ reason: null })] },
            'Flagged claim 1: "reason" must say why the claim is flagged.',
        ],
        [
            { checked: 1, flagged: [flagged({ question: 3 })] },
            'Flagged claim 1: "question" must be text or null.',
        ],
    ])('sends back %j', (body, error) => {
        expect(claimError(body)).toBe(error)
    })

    it('sends back a reply with no block', () => {
        expect(parseClaimsReply('All good!', DOCUMENT)).toEqual({
            error: 'The reply has no <claims> block.',
        })
    })
})

describe('lineOfQuote', () => {
    it('finds an exact quote, also across lines', () => {
        expect(lineOfQuote(DOCUMENT, '## Experience')).toBe(3)
        expect(lineOfQuote(DOCUMENT, 'billing\n- Cut')).toBe(5)
    })

    it('finds a quote retyped with plain quotes, other spacing or case', () => {
        expect(lineOfQuote(DOCUMENT, 'cut  deploy time by "40%"')).toBe(6)
    })

    it('is null for text the document lacks', () => {
        expect(lineOfQuote(DOCUMENT, 'Kubernetes')).toBeNull()
        expect(lineOfQuote(DOCUMENT, '   ')).toBeNull()
    })
})

const entry = (overrides: Partial<JournalEntry> = {}): JournalEntry =>
    ({
        id: 'entry-id',
        workExperienceId: 'job-id',
        type: 'project',
        title: 'Billing migration',
        startMonth: '2021-01',
        endMonth: null,
        description: 'Mentored two engineers.',
        keyMetrics: [],
        tags: ['Go'],
        ...overrides,
    }) as JournalEntry

const saved = entry()
const standalone = entry({ id: 'side-id', workExperienceId: null, title: 'Side project' })
const journal = resumeJournalOf(
    null,
    [
        {
            id: 'job-id',
            title: 'Engineer',
            company: { name: 'Acme' } as Company,
            startMonth: '2020-01',
            endMonth: null,
            description: null,
            tags: [],
            entries: [saved],
        } as unknown as WorkExperience,
    ],
    [standalone],
    [],
    [],
    [],
)
const originals = new Map([saved, standalone].map((e) => [e.id, e]))

const changesBlock = (changes: unknown) =>
    `<journal-changes>${JSON.stringify({ changes })}</journal-changes>`

function readChanges(changes: unknown) {
    const parsed = parseChangesReply(changesBlock(changes), journal, originals)
    if ('error' in parsed) throw new Error(parsed.error)
    return parsed.value
}

const changeError = (changes: unknown) => {
    const parsed = parseChangesReply(changesBlock(changes), journal, originals)
    return 'error' in parsed ? parsed.error : null
}

describe('parseChangesReply', () => {
    it('reads an update to a job entry over the saved fields', () => {
        expect(
            readChanges([
                { op: 'update', ref: 'entry-1', fields: { description: 'Led five engineers.' } },
            ]),
        ).toEqual([
            {
                kind: 'updated',
                workExperienceId: 'job-id',
                owner: 'Engineer at Acme',
                original: saved,
                entry: {
                    type: 'project',
                    title: 'Billing migration',
                    startMonth: '2021-01',
                    endMonth: null,
                    description: 'Led five engineers.',
                    keyMetrics: [],
                    tags: ['Go'],
                },
            },
        ])
    })

    it('reads an update to an entry outside any job', () => {
        const [change] = readChanges([{ op: 'update', ref: 'entry-2', fields: { tags: ['Rust'] } }])
        expect(change).toMatchObject({ workExperienceId: null, owner: null, original: standalone })
    })

    it('reads a new entry under a job, or outside any', () => {
        const fields = { title: 'CKA', type: 'Accomplishment', startMonth: '2023-04' }
        expect(
            readChanges([
                { op: 'add', job: 'job-1', fields },
                { op: 'add', job: null, fields: { title: 'Talk' } },
            ]),
        ).toEqual([
            {
                kind: 'new',
                workExperienceId: 'job-id',
                owner: 'Engineer at Acme',
                entry: {
                    type: 'accomplishment',
                    title: 'CKA',
                    startMonth: '2023-04',
                    endMonth: null,
                    description: null,
                    keyMetrics: [],
                    tags: [],
                },
            },
            expect.objectContaining({ kind: 'new', workExperienceId: null, owner: null }),
        ])
    })

    it('reads an empty list as no changes', () => {
        expect(readChanges([])).toEqual([])
    })

    it.each([
        [
            [{ op: 'add', job: 'job-9', fields: { title: 'X' } }],
            'Change 1: There is no job "job-9".',
        ],
        [[{ op: 'add', job: null, fields: {} }], 'Change 1: "title" is required.'],
        [
            [{ op: 'add', job: null, fields: { title: 'X', id: 'sneaky' } }],
            'Change 1: Unknown field "id".',
        ],
        [[{ op: 'update', ref: 'entry-9', fields: {} }], 'Change 1: There is no entry "entry-9".'],
        [[{ op: 'update', ref: 'job-1', fields: {} }], 'Change 1: There is no entry "job-1".'],
        [
            [{ op: 'update', ref: 'entry-1', fields: { endMonth: '2020-01' } }],
            'Change 1: "endMonth" is before "startMonth".',
        ],
        [
            [
                { op: 'update', ref: 'entry-1', fields: { title: 'A' } },
                { op: 'update', ref: 'entry-1', fields: { tags: [] } },
            ],
            'Change 2: "entry-1" is changed twice; put both in one change.',
        ],
        [
            [{ op: 'remove', ref: 'entry-1' }],
            'Change 1: Unknown op "remove"; use "add" or "update".',
        ],
    ])('sends back %j', (changes, error) => {
        expect(changeError(changes)).toBe(error)
    })

    it('sends back a block without a changes list', () => {
        const parsed = parseChangesReply(
            '<journal-changes>{}</journal-changes>',
            journal,
            originals,
        )
        expect(parsed).toEqual({ error: '"changes" must be a list.' })
    })
})
