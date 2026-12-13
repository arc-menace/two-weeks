// ReadCompanySiteName: the homepage's name for a company being created, or null to fall back on.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CancelReadCompanySiteName, ReadCompanySiteName } from '../../../src/main/company/siteName'
import { fakeWeb, html } from './fakeWeb'

const HOME = 'https://acme.com/'
const ldJson = (value: unknown) =>
    `<script type="application/ld+json">${JSON.stringify(value)}</script>`

afterEach(() => vi.unstubAllGlobals())

describe('ReadCompanySiteName', () => {
    it('reads og:site_name first', async () => {
        fakeWeb({
            [HOME]: html(
                `<head><meta property="og:site_name" content="Acme Rockets">${ldJson({
                    '@type': 'Organization',
                    legalName: 'Acme Rockets, Inc.',
                })}</head>`,
            ),
        })
        expect(await ReadCompanySiteName('r', 'acme.com')).toBe('Acme Rockets')
    })

    it('falls back to the Organization legalName', async () => {
        fakeWeb({
            [HOME]: html(
                `<head>${ldJson({ '@type': 'Organization', legalName: 'Acme Rockets, Inc.' })}</head>`,
            ),
        })
        expect(await ReadCompanySiteName('r', 'acme.com')).toBe('Acme Rockets, Inc.')
    })

    it('is null for a site with no name, a blocked site or a bad url', async () => {
        fakeWeb({
            [HOME]: html('<head><title>Home</title></head>'),
            'https://blocked.com/': { status: 403, body: 'no' },
        })
        expect(await ReadCompanySiteName('r', 'acme.com')).toBeNull()
        expect(await ReadCompanySiteName('r', 'blocked.com')).toBeNull()
        expect(await ReadCompanySiteName('r', 'not a url')).toBeNull()
    })

    it('reads only the homepage', async () => {
        const web = fakeWeb({
            [HOME]: html(
                '<head><meta property="og:site_name" content="Acme"></head><a href="/about">About</a>',
            ),
        })
        await ReadCompanySiteName('r', 'acme.com')
        expect(web.requested).toEqual([HOME])
    })

    it('does not read a platform page', async () => {
        const web = fakeWeb({})
        expect(await ReadCompanySiteName('r', 'linkedin.com/company/acme')).toBeNull()
        expect(web.requested).toEqual([])
    })

    it('resolves null when cancelled', async () => {
        vi.stubGlobal(
            'fetch',
            (_url: string, init: RequestInit) =>
                new Promise((_resolve, reject) =>
                    init.signal!.addEventListener('abort', () => reject(new Error('aborted'))),
                ),
        )
        const read = ReadCompanySiteName('r', 'acme.com')
        await CancelReadCompanySiteName('r')
        expect(await read).toBeNull()
    })
})
