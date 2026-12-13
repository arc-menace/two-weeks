import { describe, expect, it } from 'vitest'
import {
    contactDraftOf,
    contactFromDraft,
    contactFromName,
    emptyContactDraft,
    newContactFromDraft,
    type ContactDraft,
} from '../../../src/drafts/contactDraft'
import { buildCompany, buildContact } from '../helpers/models'

const contactDraft = (overrides: Partial<ContactDraft> = {}): ContactDraft => ({
    firstName: 'Jane',
    lastName: '',
    email: '',
    phone: '',
    profileUrl: '',
    notes: '',
    jobTitle: '',
    companyId: null,
    preferredContactMethod: '',
    agreedToBeReference: false,
    ...overrides,
})

describe('contactDraftOf', () => {
    it('turns a sparse contact into empty strings', () => {
        expect(contactDraftOf(buildContact({ firstName: 'Jane', lastName: null }))).toEqual({
            firstName: 'Jane',
            lastName: '',
            email: '',
            phone: '',
            profileUrl: '',
            notes: '',
            jobTitle: '',
            companyId: null,
            preferredContactMethod: '',
            agreedToBeReference: false,
        })
    })

    it('copies a full contact', () => {
        const company = buildCompany()
        expect(
            contactDraftOf(
                buildContact({
                    firstName: 'Jane',
                    lastName: 'Doe',
                    email: 'j@d.example',
                    phone: '555',
                    profileUrl: 'https://x.example/j',
                    notes: 'Met at a meetup',
                    jobTitle: 'CTO',
                    company,
                    preferredContactMethod: 'email',
                    agreedToBeReference: true,
                }),
            ),
        ).toEqual({
            firstName: 'Jane',
            lastName: 'Doe',
            email: 'j@d.example',
            phone: '555',
            profileUrl: 'https://x.example/j',
            notes: 'Met at a meetup',
            jobTitle: 'CTO',
            companyId: company.id,
            preferredContactMethod: 'email',
            agreedToBeReference: true,
        })
    })
})

describe('contactFromDraft', () => {
    it('carries the id, trims the first name and nulls blank optional fields', () => {
        expect(contactFromDraft('k1', contactDraft({ firstName: ' Jane ', notes: '  ' }))).toEqual({
            id: 'k1',
            firstName: 'Jane',
            lastName: null,
            email: null,
            phone: null,
            profileUrl: null,
            notes: null,
            jobTitle: null,
            companyId: null,
            preferredContactMethod: null,
            agreedToBeReference: false,
        })
    })

    it('keeps trimmed values, the company and the reference flag', () => {
        expect(
            contactFromDraft(
                'k1',
                contactDraft({
                    lastName: ' Doe ',
                    email: ' j@d.example ',
                    phone: '555',
                    profileUrl: 'https://x.example',
                    notes: 'n',
                    jobTitle: 'CTO',
                    companyId: 'c1',
                    preferredContactMethod: 'phone',
                    agreedToBeReference: true,
                }),
            ),
        ).toEqual({
            id: 'k1',
            firstName: 'Jane',
            lastName: 'Doe',
            email: 'j@d.example',
            phone: '555',
            profileUrl: 'https://x.example',
            notes: 'n',
            jobTitle: 'CTO',
            companyId: 'c1',
            preferredContactMethod: 'phone',
            agreedToBeReference: true,
        })
    })
})

describe('contactFromName', () => {
    it.each([
        ['Jane', 'Jane', null],
        ['Jane Doe', 'Jane', 'Doe'],
        ['  Jane   van   der  Berg  ', 'Jane', 'van der Berg'],
        ['', '', null],
        ['   ', '', null],
    ])('splits %j into first %j and last %j', (name, firstName, lastName) => {
        expect(contactFromName(name)).toMatchObject({ firstName, lastName })
    })

    it('leaves every other field empty and not a reference', () => {
        expect(contactFromName('Jane Doe')).toEqual({
            firstName: 'Jane',
            lastName: 'Doe',
            email: null,
            phone: null,
            profileUrl: null,
            notes: null,
            jobTitle: null,
            companyId: null,
            preferredContactMethod: null,
            agreedToBeReference: false,
        })
    })
})

describe('emptyContactDraft', () => {
    it('is blank with no company by default', () => {
        expect(emptyContactDraft()).toEqual(contactDraft({ firstName: '' }))
    })

    it('prefills the company', () => {
        expect(emptyContactDraft('c1')).toEqual(contactDraft({ firstName: '', companyId: 'c1' }))
    })
})

describe('newContactFromDraft', () => {
    it('has no id and keeps the company', () => {
        const contact = newContactFromDraft(contactDraft({ companyId: 'c1' }))
        expect(contact).not.toHaveProperty('id')
        expect(contact).toMatchObject({ firstName: 'Jane', companyId: 'c1' })
    })
})
