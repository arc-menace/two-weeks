// Research facts the user kept: how they sit over the profile's, how stored JSON is read back,
// and where the notes go.
import { describe, expect, it } from 'vitest'
import { appendNotes, companyFacts, readCompanyResearch } from '../../src/shared/companyResearch'
import { companyProfileForPrompt } from '../../src/shared/companyProfile'
import type { Company } from '../../src/models'
import { buildCompanyProfile } from '../main/helpers/factories'

const source = { title: 'Newsroom', url: 'https://acme.example/news' }
const profile = buildCompanyProfile({
    gleif: {
        lei: '5493001KJTIIGC8Y1R12',
        legalName: 'Acme Corp',
        jurisdiction: 'US-DE',
        status: null,
        legalAddress: null,
        headquarters: null,
    },
})

describe('companyFacts', () => {
    it('replaces a profile fact by label and adds new ones after', () => {
        const facts = companyFacts({
            profile,
            research: {
                version: 1,
                facts: [
                    { label: 'Funding', value: 'Series B', source },
                    { label: 'Legal name', value: 'Acme Corporation', source },
                ],
            },
        })
        expect(facts.map((f) => [f.label, f.value, f.source])).toEqual([
            ['Legal name', 'Acme Corporation', 'research'],
            ['Incorporated', 'US-DE', 'gleif'],
            ['Funding', 'Series B', 'research'],
        ])
        expect(facts[0]).toMatchObject({ sourceUrl: source.url, sourceTitle: 'Newsroom' })
    })

    it('shows research with no profile at all', () => {
        const facts = companyFacts({
            profile: null,
            research: { version: 1, facts: [{ label: 'CEO', value: 'Dana', source }] },
        })
        expect(facts.map((f) => f.label)).toEqual(['CEO'])
    })

    it('reaches the prompt card too', () => {
        const card = JSON.parse(
            companyProfileForPrompt({
                name: 'Acme',
                url: null,
                profile,
                research: {
                    version: 1,
                    facts: [{ label: 'Legal name', value: 'Acme Inc', source }],
                },
            } as Company),
        ) as Record<string, unknown>
        expect(card['Legal name']).toBe('Acme Inc')
    })
})

describe('readCompanyResearch', () => {
    it('reads null for missing, another version or no facts', () => {
        expect(readCompanyResearch(null)).toBeNull()
        expect(readCompanyResearch({ version: 2, facts: [] })).toBeNull()
        expect(readCompanyResearch({ version: 1 })).toBeNull()
    })

    it('drops stored facts that no longer validate', () => {
        const parsed = {
            version: 1,
            facts: [
                { label: 'CEO', value: 'Dana', source },
                { label: 'CEO', value: 'Dana', source: { title: 'x', url: 'ftp://x.example' } },
                { label: 'Mascot', value: 'Bird', source },
            ],
        }
        expect(readCompanyResearch(parsed)?.facts).toEqual([
            { label: 'CEO', value: 'Dana', source },
        ])
    })

    it('keeps one stored fact per label, the last one, in first-seen order', () => {
        const parsed = {
            version: 1,
            facts: [
                { label: 'CEO', value: 'Old', source },
                { label: 'Funding', value: 'Series A', source },
                { label: 'CEO', value: 'New', source },
            ],
        }
        expect(readCompanyResearch(parsed)?.facts.map((f) => [f.label, f.value])).toEqual([
            ['CEO', 'New'],
            ['Funding', 'Series A'],
        ])
    })
})

describe('appendNotes', () => {
    it("goes after the user's notes with a blank line", () => {
        expect(appendNotes('Mine.\n', 'New.')).toBe('Mine.\n\nNew.')
        expect(appendNotes(null, 'New.')).toBe('New.')
        expect(appendNotes('Mine.', null)).toBe('Mine.')
        expect(appendNotes('  ', null)).toBeNull()
    })
})
