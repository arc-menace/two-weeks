import type { CompanyProfile } from '../shared/companyProfile'
import type { CompanyResearch } from '../shared/companyResearch'
import type { DeletableDbModel, NewDeletableDbModel } from './modelAbstractions'

/** Where a company's cached logo image came from. 'site' is scraped from the
 *  company's own url; 'user' is a file the user picked, or with no file, a logo
 *  they removed. Auto-lookup never touches either. */
export type CompanyLogoSource = 'site' | 'user'

/** Runtime companion to CompanyLogoSource — the mapper validates against it. */
export const LOGO_SOURCES = ['site', 'user'] as const satisfies readonly CompanyLogoSource[]

/** The columns the logo pipeline owns. Named once so `NewCompany` can drop
 *  them and the update handler can be seen not to write them. */
export type CompanyLogoField =
    'logoFileName' | 'logoSource' | 'logoFetchedAt' | 'logoLookupFailed' | 'logoLookupBlocked'

export interface Company extends DeletableDbModel {
    name: string
    url: string | null
    phone: string | null
    description: string | null
    /** A reviews page the user pasted, on any review site. */
    reviewsUrl: string | null
    /** Copied in by the user from the reviews page, in tenths of a star (38 = 3.8). */
    reviewsRating: number | null
    /** When the rating last changed. Set by the handler, never the payload. */
    reviewsCheckedAt: Date | null

    /** Basename of the cached image in the app's logo directory, or null when
     *  the company has no logo. Read it through `imageAssetSrc()`. */
    logoFileName: string | null
    logoSource: CompanyLogoSource | null
    logoFetchedAt: Date | null
    /** A lookup ran and came back empty. Suppresses automatic retries. */
    logoLookupFailed: boolean
    /** That failed lookup was the site refusing automated requests. Meaningless unless logoLookupFailed. */
    logoLookupBlocked: boolean

    /** What the profile lookup found on the site, DNS, job board and registries. */
    profile: CompanyProfile | null
    profileFetchedAt: Date | null

    /** Facts the user kept from AI research; they override the profile's. */
    research: CompanyResearch | null
    researchedAt: Date | null
}

/** Written only by the profile lookup and SaveCompanyResearch, like the logo columns. */
export type CompanyProfileField = 'profile' | 'profileFetchedAt' | 'research' | 'researchedAt'

/** The logo columns are managed by the logo pipeline — resolve / pick / clear —
 *  so nothing creating a company has anything to say about them. */
export type NewCompany = Omit<
    NewDeletableDbModel<Company>,
    CompanyLogoField | CompanyProfileField | 'reviewsCheckedAt'
>

export type CompanyUpdate = NewCompany & { id: string }

/** What a listing carries of its company (sc-194): every tracker read sends one per
 *  listing, and the rest of the row, profile included, is one `company:get` away. */
export type CompanyRef = Pick<Company, 'id' | 'name'>

/** What a company delete moved to `movedTo`, so its undo can move it back. */
export type CompanyDeletion = {
    movedTo: string | null
    /** Listings at the company, and listings it was the agency for. */
    companyListingIds: string[]
    hirerListingIds: string[]
    /** Listing id to the office it had at the deleted company, which the move cleared. */
    companyLocationIds: Record<string, string>
}

/**
 * How well a company matches a search term: name is worth most, then notes,
 * then url, and a company can score on more than one. Zero means no match at
 * all, which is what the companies list filters on.
 *
 * Matching is case-insensitive — folded here rather than at the call site,
 * which can lowercase the term but has no way to lowercase the company.
 */
export function calculateCompanySearchScore(company: Company, searchTerm: string): number {
    const term = searchTerm.toLowerCase()
    let searchScore = 0

    if (company.name.toLowerCase().includes(term)) {
        searchScore += 3
    }

    if (company.description?.toLowerCase().includes(term)) {
        searchScore += 2
    }

    if (company.url?.toLowerCase().includes(term)) {
        searchScore += 1
    }

    return searchScore
}
