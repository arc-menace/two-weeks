// A new company's name from its host, and an existing company found by its website.
import { describe, expect, it } from 'vitest'
import { findCompanyByHost, nameFromHost } from '../../src/shared/companyHost'

describe('nameFromHost', () => {
    it.each([
        ['acme.com', 'Acme'],
        ['https://www.acme.com/about', 'Acme'],
        ['acme-rockets.co.uk', 'Acme Rockets'],
        ['careers.acme.io', 'Acme'],
    ])('%s is %s', (url, name) => {
        expect(nameFromHost(url)).toBe(name)
    })

    it('is null for a platform page or a bad url', () => {
        expect(nameFromHost('linkedin.com/company/acme')).toBeNull()
        expect(nameFromHost('acme')).toBeNull()
        expect(nameFromHost('')).toBeNull()
    })
})

describe('findCompanyByHost', () => {
    const companies = [
        { id: 'a', url: 'https://www.acme.com/' },
        { id: 'b', url: 'https://linkedin.com/company/hooli' },
        { id: 'c', url: null },
    ]
    const find = (url: string) => findCompanyByHost(companies, url)?.id ?? null

    it('matches the host whatever the scheme, www or path', () => {
        expect(find('acme.com')).toBe('a')
        expect(find('http://acme.com/careers')).toBe('a')
    })

    it('does not match another host or a shared platform', () => {
        expect(find('careers.acme.com')).toBeNull()
        expect(find('linkedin.com/company/other')).toBeNull()
    })
})
