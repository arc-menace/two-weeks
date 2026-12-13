// A parsed name selects an existing company only on a real match. A miss leaves
// the name for the user to accept; a false match silently files the application
// under someone else's company, which is the worse failure.
import { describe, expect, it } from 'vitest'
import { companyNameKey, findCompanyByName } from '../../src/shared/companyName'

const companies = [
    { id: 'a', name: 'Acme' },
    { id: 'b', name: 'Procter & Gamble' },
    { id: 'c', name: 'Acme Labs' },
    { id: 'd', name: 'Société Générale' },
]
const find = (name: string) => findCompanyByName(companies, name)?.id ?? null

describe('findCompanyByName', () => {
    it.each([
        ['the same name', 'Acme', 'a'],
        ['other case', 'ACME', 'a'],
        ['a legal suffix', 'Acme, Inc.', 'a'],
        ['stacked suffixes', 'Acme Co. LLC', 'a'],
        ['"and" for "&"', 'Procter and Gamble', 'b'],
        ['other punctuation', 'Procter & Gamble Co.', 'b'],
        ['accented letters', 'SOCIÉTÉ GÉNÉRALE SA', 'd'],
        ['extra spaces', '  Acme   Labs ', 'c'],
        ['dotted initials', 'Acme L.L.C.', 'a'],
        ['S.A.', 'Acme S.A.', 'a'],
        ['N.V.', 'Acme N.V.', 'a'],
        ['S.p.A.', 'Acme S.p.A.', 'a'],
        ['K.K.', 'Acme K.K.', 'a'],
        ['Pty Ltd', 'Acme Pty Ltd', 'a'],
        ['Pvt. Ltd.', 'Acme Pvt. Ltd.', 'a'],
        ['Private Limited', 'Acme Private Limited', 'a'],
        ['GmbH & Co. KG', 'Acme GmbH & Co. KG', 'a'],
        ['& Co.', 'Acme & Co.', 'a'],
        ['Nordic forms', 'Acme Oyj', 'a'],
        ['Ltda', 'Acme Ltda.', 'a'],
        ['SE', 'Acme SE', 'a'],
        ['PBC', 'Acme, PBC', 'a'],
    ])('matches across %s', (_case, name, id) => {
        expect(find(name)).toBe(id)
    })

    it.each([
        ['a longer name', 'Acme Robotics'],
        ['a shorter name', 'Labs'],
        ['an unrelated name', 'Globex'],
        ['nothing', '  '],
        ['only punctuation', '&&'],
    ])('does not match %s', (_case, name) => {
        expect(find(name)).toBeNull()
    })

    it('reads no companies as no match', () => {
        expect(findCompanyByName([], 'Acme')).toBeNull()
    })
})

describe('companyNameKey', () => {
    it('keeps a name that only looks like a suffix', () => {
        expect(companyNameKey('Inc')).toBe('inc')
        expect(companyNameKey('Company')).toBe('company')
    })

    it('joins dotted or spaced initials but leaves lone letters', () => {
        expect(companyNameKey('J.P. Morgan')).toBe(companyNameKey('JP Morgan'))
        expect(companyNameKey('AT&T')).toBe('at and t')
        expect(companyNameKey('Plan B')).toBe('plan b')
    })
})
