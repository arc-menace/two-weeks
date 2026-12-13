// The company-specific half of the logo rules: what the logo columns mean and
// when a lookup may run. The scheme, image types, caps and monogram are
// owner-agnostic and live in imageAsset.ts. Same import rules as
// ipcContract.ts: no electron, no node.
import type { Company, CompanyLogoSource } from '../models'

/** A logo the Logo modal shows until Done saves it; main holds the bytes under `token`. */
export type CompanyLogoDraft = { token: string; src: string; source: CompanyLogoSource }

/** A lookup from the Logo modal: the logo it found, or why there is none. */
export type CompanyLogoFind = { draft: CompanyLogoDraft } | { draft: null; blocked: boolean }

/** How long a resolved logo is considered current. Sites rebrand, but not
 *  often enough to justify re-fetching on any shorter cycle. */
export const LOGO_REFRESH_DAYS = 90

/**
 * What a company's logo columns add up to. This is the only reader of their
 * combinations, so callers can't each decode a mix differently.
 *
 * - `none`: never looked up.
 * - `site`: found on the company's site; `fresh` until LOGO_REFRESH_DAYS pass.
 * - `user`: an image the user chose.
 * - `removed`: the user removed the logo, so lookups leave it alone.
 * - `failed`: the last lookup found nothing; `hasImage` when an older site
 *   image is still cached, `blocked` when the site refused us.
 * - `pending`: the url changed, so the cached site image waits for a new lookup.
 */
export type LogoState =
    | { kind: 'none' }
    | { kind: 'site'; fresh: boolean }
    | { kind: 'user' }
    | { kind: 'removed' }
    | { kind: 'failed'; hasImage: boolean; blocked: boolean }
    | { kind: 'pending' }

export function logoState(company: Company, now: Date = new Date()): LogoState {
    const { logoFileName, logoSource, logoFetchedAt } = company
    // Ahead of the failure flag: picking an image clears it, and no lookup runs on a chosen one.
    if (logoSource === 'user' && logoFileName) return { kind: 'user' }
    // Ahead of removed: "Find logo" on a removed logo can still miss, and the page says so.
    if (company.logoLookupFailed)
        return {
            kind: 'failed',
            hasImage: logoFileName !== null,
            blocked: company.logoLookupBlocked,
        }
    if (logoSource === 'user') return { kind: 'removed' }
    if (logoSource !== 'site') return { kind: 'none' }
    // A url change clears only the fetch time, so the old image shows until the new lookup lands.
    if (!logoFileName || !logoFetchedAt) return { kind: 'pending' }

    const ageDays = (now.getTime() - logoFetchedAt.getTime()) / 86_400_000
    return { kind: 'site', fresh: ageDays <= LOGO_REFRESH_DAYS }
}

/**
 * Whether an automatic lookup should run for this company. The renderer queues
 * these on startup; main only ever does what it is told, so the rule that
 * protects against re-scraping the same dead site every launch lives here.
 *
 * A failed lookup is not retried automatically — clearing that is an explicit
 * user action. A logo the user picked or removed is left alone.
 */
export function companyLogoNeedsLookup(company: Company, now: Date = new Date()): boolean {
    if (!company.url) return false
    const state = logoState(company, now)
    switch (state.kind) {
        case 'none':
        case 'pending':
            return true
        case 'site':
            return !state.fresh
        case 'user':
        case 'removed':
        case 'failed':
            return false
    }
}

/** Whether a new url makes the logo stale. One the user chose or removed is theirs on any url. */
export function logoFollowsUrl(company: Company): boolean {
    // Not logoState(): a removed logo whose "Find logo" missed reads as failed, yet is still theirs.
    return company.logoSource !== 'user'
}

/** Whether a lookup that started from `before` may still write over `after`. A pick, clear, url
 *  edit or other lookup that landed while it fetched wins. */
export function logoLookupStillCurrent(before: Company, after: Company): boolean {
    return (
        after.url === before.url &&
        after.logoFileName === before.logoFileName &&
        after.logoSource === before.logoSource
    )
}
