// What the logo columns mean and when an automatic lookup may run. The rules
// are what stop the app re-scraping a dead site on every launch, or
// overwriting a logo the user picked.
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Company } from '../../src/models'
import {
    LOGO_REFRESH_DAYS,
    companyLogoNeedsLookup,
    logoFollowsUrl,
    logoLookupStillCurrent,
    logoState,
    type LogoState,
} from '../../src/shared/companyLogo'

const DAY_MS = 86_400_000
const NOW = new Date(2026, 9, 14, 12)
const daysAgo = (days: number, extraMs = 0) => new Date(NOW.getTime() - days * DAY_MS - extraMs)

function company(overrides: Partial<Company> = {}): Company {
    return {
        id: 'c1',
        objectCreated: new Date(2026, 0, 1),
        objectUpdated: null,
        objectDeleted: null,
        name: 'Acme',
        url: 'https://acme.com',
        description: null,
        phone: null,
        reviewsUrl: null,
        reviewsRating: null,
        reviewsCheckedAt: null,
        logoFileName: 'acme.png',
        logoSource: 'site',
        logoFetchedAt: daysAgo(1),
        logoLookupFailed: false,
        logoLookupBlocked: false,
        profile: null,
        profileFetchedAt: null,
        research: null,
        researchedAt: null,
        ...overrides,
    }
}

describe('companyLogoNeedsLookup', () => {
    afterEach(() => {
        vi.useRealTimers()
    })

    it('looks up a company with a url and no logo yet', () => {
        const c = company({ logoFileName: null, logoSource: null, logoFetchedAt: null })
        expect(companyLogoNeedsLookup(c, NOW)).toBe(true)
    })

    it('looks up when the file name is missing but a fetch time is recorded', () => {
        expect(companyLogoNeedsLookup(company({ logoFileName: null }), NOW)).toBe(true)
    })

    it('looks up when the file name is present but the fetch time is missing', () => {
        expect(companyLogoNeedsLookup(company({ logoFetchedAt: null }), NOW)).toBe(true)
    })

    it('leaves a recently fetched logo alone', () => {
        expect(companyLogoNeedsLookup(company({ logoFetchedAt: daysAgo(1) }), NOW)).toBe(false)
    })

    it('leaves a logo fetched just now alone', () => {
        expect(companyLogoNeedsLookup(company({ logoFetchedAt: NOW }), NOW)).toBe(false)
    })

    it('leaves a logo exactly at the refresh age alone', () => {
        const c = company({ logoFetchedAt: daysAgo(LOGO_REFRESH_DAYS) })
        expect(companyLogoNeedsLookup(c, NOW)).toBe(false)
    })

    it('refreshes a logo a moment past the refresh age', () => {
        const c = company({ logoFetchedAt: daysAgo(LOGO_REFRESH_DAYS, 1) })
        expect(companyLogoNeedsLookup(c, NOW)).toBe(true)
    })

    it('refreshes a logo from long ago', () => {
        expect(companyLogoNeedsLookup(company({ logoFetchedAt: daysAgo(400) }), NOW)).toBe(true)
    })

    it('never replaces a logo the user picked, however old', () => {
        const c = company({ logoSource: 'user', logoFetchedAt: daysAgo(400) })
        expect(companyLogoNeedsLookup(c, NOW)).toBe(false)
    })

    it('never looks up a logo the user removed', () => {
        const c = company({ logoSource: 'user', logoFileName: null, logoFetchedAt: null })
        expect(companyLogoNeedsLookup(c, NOW)).toBe(false)
    })

    it('does not retry a lookup that failed', () => {
        const c = company({ logoLookupFailed: true, logoFileName: null, logoFetchedAt: null })
        expect(companyLogoNeedsLookup(c, NOW)).toBe(false)
    })

    it('does not refresh a stale logo once a lookup has failed', () => {
        const c = company({ logoLookupFailed: true, logoFetchedAt: daysAgo(400) })
        expect(companyLogoNeedsLookup(c, NOW)).toBe(false)
    })

    it.each([
        ['no url', null],
        ['an empty url', ''],
    ])('does nothing for a company with %s', (_label, url) => {
        const c = company({ url, logoFileName: null, logoFetchedAt: null })
        expect(companyLogoNeedsLookup(c, NOW)).toBe(false)
    })

    it('reads the clock when no time is given', () => {
        vi.useFakeTimers()
        vi.setSystemTime(NOW)
        expect(
            companyLogoNeedsLookup(company({ logoFetchedAt: daysAgo(LOGO_REFRESH_DAYS, 1) })),
        ).toBe(true)
        expect(companyLogoNeedsLookup(company({ logoFetchedAt: daysAgo(LOGO_REFRESH_DAYS) }))).toBe(
            false,
        )
    })
})

describe('logoState', () => {
    afterEach(() => {
        vi.useRealTimers()
    })

    const removed = { logoSource: 'user', logoFileName: null, logoFetchedAt: null } as const
    const cases: [string, Partial<Company>, LogoState][] = [
        [
            'never looked up',
            { logoFileName: null, logoSource: null, logoFetchedAt: null },
            { kind: 'none' },
        ],
        ['found on the site recently', {}, { kind: 'site', fresh: true }],
        [
            'found on the site exactly at the refresh age',
            { logoFetchedAt: daysAgo(LOGO_REFRESH_DAYS) },
            { kind: 'site', fresh: true },
        ],
        [
            'found on the site a moment past the refresh age',
            { logoFetchedAt: daysAgo(LOGO_REFRESH_DAYS, 1) },
            { kind: 'site', fresh: false },
        ],
        [
            'found on the site, with a stale blocked flag from an earlier miss',
            { logoLookupBlocked: true },
            { kind: 'site', fresh: true },
        ],
        ['chosen by the user', { logoSource: 'user' }, { kind: 'user' }],
        [
            'chosen by the user long ago',
            { logoSource: 'user', logoFetchedAt: daysAgo(400) },
            { kind: 'user' },
        ],
        ['removed by the user', removed, { kind: 'removed' }],
        [
            'a miss with nothing cached',
            { logoFileName: null, logoSource: null, logoFetchedAt: NOW, logoLookupFailed: true },
            { kind: 'failed', hasImage: false, blocked: false },
        ],
        [
            'a miss the site blocked',
            {
                logoFileName: null,
                logoSource: null,
                logoLookupFailed: true,
                logoLookupBlocked: true,
            },
            { kind: 'failed', hasImage: false, blocked: true },
        ],
        [
            'a miss that kept an older site image',
            { logoLookupFailed: true, logoFetchedAt: NOW },
            { kind: 'failed', hasImage: true, blocked: false },
        ],
        [
            'a miss on "Find logo" after a remove',
            { ...removed, logoLookupFailed: true },
            { kind: 'failed', hasImage: false, blocked: false },
        ],
        [
            'a site image waiting for a lookup after a url change',
            { logoFetchedAt: null },
            { kind: 'pending' },
        ],
        ['a site source with no file', { logoFileName: null }, { kind: 'pending' }],
    ]

    it.each(cases)('reads %s', (_label, overrides, expected) => {
        expect(logoState(company(overrides), NOW)).toEqual(expected)
    })

    it('reads the clock when no time is given', () => {
        vi.useFakeTimers()
        vi.setSystemTime(NOW)
        const stale = company({ logoFetchedAt: daysAgo(LOGO_REFRESH_DAYS, 1) })
        expect(logoState(stale)).toEqual({ kind: 'site', fresh: false })
    })
})

describe('logoFollowsUrl', () => {
    it.each([
        ['a site logo', {}, true],
        ['no logo yet', { logoFileName: null, logoSource: null, logoFetchedAt: null }, true],
        ['a miss', { logoLookupFailed: true }, true],
        ['a chosen logo', { logoSource: 'user' }, false],
        ['a removed logo', { logoSource: 'user', logoFileName: null }, false],
        [
            'a removed logo whose lookup then missed',
            { logoSource: 'user', logoFileName: null, logoLookupFailed: true },
            false,
        ],
    ] as [string, Partial<Company>, boolean][])('%s', (_label, overrides, expected) => {
        expect(logoFollowsUrl(company(overrides))).toBe(expected)
    })
})

describe('logoLookupStillCurrent', () => {
    it('lets a lookup land on the row it started from', () => {
        expect(logoLookupStillCurrent(company(), company())).toBe(true)
    })

    it('lets a lookup land over a miss recorded meanwhile', () => {
        const missed = company({ logoLookupFailed: true, logoFetchedAt: NOW })
        expect(logoLookupStillCurrent(company(), missed)).toBe(true)
    })

    it.each([
        ['the url changed', { url: 'https://new.example' }],
        ['the user picked an image', { logoFileName: 'picked.png', logoSource: 'user' }],
        ['the user removed the logo', { logoFileName: null, logoSource: 'user' }],
        ['another lookup found a new image', { logoFileName: 'newer.png' }],
    ] as [string, Partial<Company>][])('drops a lookup when %s', (_label, overrides) => {
        expect(logoLookupStillCurrent(company(), company(overrides))).toBe(false)
    })
})
