import { describe, expect, it } from 'vitest'
import {
    companyLocationDraftOf,
    companyLocationDraftProblem,
    companyLocationFromDraft,
    locationName,
} from '../../../src/drafts/companyLocationDraft'
import type { CompanyLocation } from '../../../src/models'

const saved: CompanyLocation = {
    id: 'hq',
    objectCreated: new Date(2026, 0, 1),
    objectUpdated: null,
    objectDeleted: null,
    companyId: 'acme',
    label: 'HQ',
    address: '1 Main St',
    commuteMinutes: 25,
    commuteMiles: 14,
}

describe('companyLocationDraft', () => {
    it('saves a location back as it was read', () => {
        expect(companyLocationFromDraft(companyLocationDraftOf(saved))).toEqual({
            label: 'HQ',
            address: '1 Main St',
            commuteMinutes: 25,
            commuteMiles: 14,
        })
    })

    it('writes blank fields as null and trims text', () => {
        const draft = { label: '  ', address: ' 2 Elm St ', commuteMinutes: '', commuteMiles: ' ' }
        expect(companyLocationFromDraft(draft)).toEqual({
            label: null,
            address: '2 Elm St',
            commuteMinutes: null,
            commuteMiles: null,
        })
    })

    it('takes the number a number input hands back', () => {
        const draft = { ...companyLocationDraftOf(saved), commuteMinutes: 40 }
        expect(companyLocationFromDraft(draft).commuteMinutes).toBe(40)
    })

    it.each([
        ['no address', { address: ' ' }, 'Add an address.'],
        ['601 minutes', { commuteMinutes: '601' }, 'A whole number from 0 to 600'],
        ['fractional miles', { commuteMiles: 2.5 }, 'A whole number from 0 to 1000'],
    ])('refuses %s', (_label, fields, problem) => {
        expect(companyLocationDraftProblem({ ...companyLocationDraftOf(saved), ...fields })).toBe(
            problem,
        )
    })

    it('has no problem with blank figures', () => {
        const draft = { ...companyLocationDraftOf(saved), commuteMinutes: '', commuteMiles: '' }
        expect(companyLocationDraftProblem(draft)).toBeNull()
    })

    it('names a location by its label, else its address', () => {
        expect(locationName(saved)).toBe('HQ')
        expect(locationName({ ...saved, label: null })).toBe('1 Main St')
    })
})
