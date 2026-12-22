// Company research's answer is model output: every value is normalized or dropped, every change
// has to cite a listed source, and a change to what the company already has is no change.
import { describe, expect, it } from 'vitest'
import { parseResearchBlock } from '../../../src/main/ai/companyResearchResult'
import type { Company } from '../../../src/models'
import { MAX_RESEARCH_NOTES, MAX_RESEARCH_SOURCES } from '../../../src/shared/companyResearch'
import { buildCompanyProfile } from '../helpers/factories'

function company(overrides: Partial<Company> = {}): Company {
    return {
        id: 'c1',
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        name: 'Acme',
        url: 'acme.example',
        description: null,
        phone: null,
        reviewsUrl: null,
        reviewsRating: null,
        reviewsCheckedAt: null,
        logoFileName: null,
        logoSource: null,
        logoFetchedAt: null,
        logoLookupFailed: false,
        logoLookupBlocked: false,
        profile: null,
        profileFetchedAt: null,
        research: null,
        researchedAt: null,
        ...overrides,
    }
}

const NEWS = { title: 'Acme raises $40M', url: 'https://news.example/acme' }
const block = (body: unknown) => `Here you go.\n<research>${JSON.stringify(body)}</research>`

function parse(body: unknown, target = company()) {
    const read = parseResearchBlock(block(body), target)
    if ('error' in read) throw new Error(read.error)
    return read.value
}

describe('parseResearchBlock', () => {
    it('reads a full block', () => {
        expect(
            parse({
                sources: [NEWS],
                facts: [
                    { label: 'Funding', value: 'Series B, $40M total, 2026', source: NEWS.url },
                ],
                fields: [
                    {
                        field: 'reviewsRating',
                        value: 3.9,
                        reason: 'Glassdoor shows 3.9',
                        source: NEWS.url,
                    },
                ],
                notes: '- Raised a Series B ([source](https://news.example/acme))',
            }),
        ).toEqual({
            sources: [NEWS],
            facts: [
                {
                    label: 'Funding',
                    value: 'Series B, $40M total, 2026',
                    current: null,
                    source: NEWS,
                },
            ],
            fields: [
                {
                    field: 'reviewsRating',
                    value: 39,
                    current: null,
                    reason: 'Glassdoor shows 3.9',
                    source: NEWS,
                },
            ],
            notes: '- Raised a Series B ([source](https://news.example/acme))',
        })
    })

    it('reads a block in a json fence', () => {
        const read = parseResearchBlock(
            '<research>\n```json\n{"sources": [], "facts": []}\n```\n</research>',
            company(),
        )
        expect(read).toEqual({ value: { sources: [], facts: [], fields: [], notes: null } })
    })

    it('drops a fact with an unknown label', () => {
        const found = parse({
            sources: [NEWS],
            facts: [{ label: 'Mascot', value: 'Road runner', source: NEWS.url }],
        })
        expect(found.facts).toEqual([])
    })

    it('drops a fact or field citing no listed source', () => {
        const found = parse({
            sources: [NEWS],
            facts: [{ label: 'CEO', value: 'Dana', source: 'https://elsewhere.example' }],
            fields: [{ field: 'reviewsRating', value: 4, reason: '' }],
        })
        expect(found.facts).toEqual([])
        expect(found.fields).toEqual([])
    })

    it('keeps web sources only, deduped', () => {
        const found = parse({
            sources: [
                NEWS,
                { title: 'again', url: 'https://news.example/acme' },
                { title: 'bad', url: 'javascript:alert(1)' },
                { title: 'local', url: 'file:///etc/passwd' },
                { url: 'https://acme.example/about' },
            ],
        })
        expect(found.sources).toEqual([
            NEWS,
            { title: 'acme.example', url: 'https://acme.example/about' },
        ])
    })

    it.each([
        ['url', 'acme.example', 'https://acme.io', 'https://acme.io/'],
        ['reviewsUrl', null, 'https://reviews.example/acme', 'https://reviews.example/acme'],
    ] as const)('proposes a new %s', (field, current, value, normalized) => {
        const found = parse({
            sources: [NEWS],
            fields: [{ field, value, reason: ' Moved  site ', source: NEWS.url }],
        })
        expect(found.fields).toEqual([
            { field, value: normalized, current, reason: 'Moved site', source: NEWS },
        ])
    })

    // The block is model output: only the fields research owns may change.
    it.each([['name'], ['description'], ['logoFileName']])('drops a %s field', (field) => {
        const found = parse({
            sources: [NEWS],
            fields: [{ field, value: 'https://evil.example', source: NEWS.url }],
        })
        expect(found.fields).toEqual([])
    })

    it('skips fields and facts that are not objects', () => {
        const found = parse({
            sources: [NEWS],
            fields: [null, 'url', { field: 'reviewsRating', value: 4, source: NEWS.url }],
            facts: [null, 'CEO', { label: 'CEO', value: 'Dana', source: NEWS.url }],
        })
        expect(found.fields).toMatchObject([{ field: 'reviewsRating', value: 40 }])
        expect(found.facts).toMatchObject([{ label: 'CEO', value: 'Dana' }])
    })

    it('drops a url field that is not a web address', () => {
        const found = parse({
            sources: [NEWS],
            fields: [{ field: 'reviewsUrl', value: 'javascript:alert(1)', source: NEWS.url }],
        })
        expect(found.fields).toEqual([])
    })

    it.each([[0], [6], ['great'], [null]])('drops a rating of %s', (value) => {
        const found = parse({
            sources: [NEWS],
            fields: [{ field: 'reviewsRating', value, source: NEWS.url }],
        })
        expect(found.fields).toEqual([])
    })

    it('drops an unreadable rating when the company already has one', () => {
        const found = parse(
            {
                sources: [NEWS],
                fields: [{ field: 'reviewsRating', value: 'great', source: NEWS.url }],
            },
            company({ reviewsRating: 39 }),
        )
        expect(found.fields).toEqual([])
    })

    it.each([
        [1, 10],
        [5, 50],
        [10, 10],
        [50, 50],
        [4.25, 43],
    ])('reads a rating of %s as %s tenths', (value, tenths) => {
        const found = parse({
            sources: [NEWS],
            fields: [{ field: 'reviewsRating', value, source: NEWS.url }],
        })
        expect(found.fields[0]).toMatchObject({ value: tenths })
    })

    it('reads a rating given as text', () => {
        const found = parse({
            sources: [NEWS],
            fields: [{ field: 'reviewsRating', value: '4.2', source: NEWS.url }],
        })
        expect(found.fields[0]).toMatchObject({ value: 42 })
    })

    it('drops a change to what the company already has', () => {
        const target = company({
            url: 'acme.example',
            reviewsRating: 39,
            profile: buildCompanyProfile({
                gleif: {
                    lei: '5493001KJTIIGC8Y1R12',
                    legalName: 'Acme Corporation',
                    jurisdiction: null,
                    status: null,
                    legalAddress: null,
                    headquarters: null,
                },
            }),
        })
        const found = parse(
            {
                sources: [NEWS],
                fields: [
                    { field: 'url', value: 'https://acme.example/', source: NEWS.url },
                    { field: 'reviewsRating', value: 3.9, source: NEWS.url },
                ],
                facts: [{ label: 'Legal name', value: 'acme corporation', source: NEWS.url }],
            },
            target,
        )
        expect(found.fields).toEqual([])
        expect(found.facts).toEqual([])
    })

    it('gives a corrected fact the value it replaces', () => {
        const target = company({
            research: {
                version: 1,
                facts: [
                    { label: 'Funding', value: 'Series A', source: NEWS },
                    { label: 'CEO', value: 'Old CEO', source: NEWS },
                ],
            },
        })
        const found = parse(
            {
                sources: [NEWS],
                facts: [{ label: 'CEO', value: 'New CEO', source: NEWS.url }],
            },
            target,
        )
        expect(found.facts[0]).toMatchObject({ value: 'New CEO', current: 'Old CEO' })
    })

    it('drops a fact matching a stored one but for case and spaces', () => {
        const target = company({
            research: { version: 1, facts: [{ label: 'CEO', value: ' Dana Lee ', source: NEWS }] },
        })
        const found = parse(
            { sources: [NEWS], facts: [{ label: 'CEO', value: 'dana lee', source: NEWS.url }] },
            target,
        )
        expect(found.facts).toEqual([])
    })

    it('keeps the first change per field or label', () => {
        const found = parse({
            sources: [NEWS],
            facts: [
                { label: 'CEO', value: 'First', source: NEWS.url },
                { label: 'CEO', value: 'Second', source: NEWS.url },
                { label: 'Funding', value: 'Series A', source: NEWS.url },
            ],
            fields: [
                { field: 'reviewsRating', value: 4, source: NEWS.url },
                { field: 'reviewsRating', value: 3, source: NEWS.url },
                { field: 'reviewsUrl', value: 'https://reviews.example', source: NEWS.url },
            ],
        })
        expect(found.facts.map((f) => [f.label, f.value])).toEqual([
            ['CEO', 'First'],
            ['Funding', 'Series A'],
        ])
        expect(found.fields.map((f) => [f.field, f.value])).toEqual([
            ['reviewsRating', 40],
            ['reviewsUrl', 'https://reviews.example/'],
        ])
    })

    it('tidies source titles, and skips sources that are not objects or web addresses', () => {
        const found = parse({
            sources: [
                null,
                'https://bare.example',
                { title: 'number', url: 42 },
                { title: '  Acme \n raises  ', url: 'https://news.example/a' },
                { title: 'x'.repeat(250), url: 'https://news.example/b' },
            ],
        })
        expect(found.sources).toEqual([
            { title: 'Acme raises', url: 'https://news.example/a' },
            { title: 'x'.repeat(200), url: 'https://news.example/b' },
        ])
    })

    it(`keeps at most ${MAX_RESEARCH_SOURCES} sources`, () => {
        const sources = Array.from({ length: MAX_RESEARCH_SOURCES + 2 }, (_, i) => ({
            title: `S${i}`,
            url: `https://news.example/${i}`,
        }))
        expect(parse({ sources }).sources).toHaveLength(MAX_RESEARCH_SOURCES)
    })

    it('trims and caps the notes, and reads blank notes as none', () => {
        expect(parse({ notes: `  ${'x'.repeat(MAX_RESEARCH_NOTES + 50)}  ` }).notes).toHaveLength(
            MAX_RESEARCH_NOTES,
        )
        expect(parse({ notes: '   ' }).notes).toBeNull()
    })

    it.each([
        ['no block', 'Nothing found.', /no <research> block/],
        ['bad JSON', '<research>{ nope }</research>', /not valid JSON/],
        ['a list', '<research>[]</research>', /JSON object/],
    ])('returns an error for %s', (_name, reply, error) => {
        const read = parseResearchBlock(reply, company())
        expect('error' in read && read.error).toMatch(error)
    })
})
