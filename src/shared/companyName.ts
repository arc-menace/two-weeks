// Whether a company name read off a listing is one the user already has. Case,
// punctuation, "&"/"and" and trailing legal suffixes are ignored, so
// "Acme, Inc." finds "Acme". Same import rules as ipcContract.ts.
import type { NewCompany } from '../models'

// US, European, Nordic, Asian and Latin American forms. Matched after joinInitials, so
// "s a" and "l l c" are already "sa" and "llc".
const LEGAL_SUFFIX =
    /\s+(?:inc|incorporated|llc|ltd|limited|corp|corporation|co|and co|company|plc|lp|llp|pbc|ulc|gmbh|ag|kg|ug|sa|sas|sarl|spa|srl|sl|nv|bv|se|ab|oy|oyj|as|asa|aps|kk|ltda|pty|pvt|pte|private)$/

/** "s a" (from "S.A.") becomes "sa", so dotted initials match their bare form. */
function joinInitials(key: string) {
    return key.replace(/(?<!\S)\p{L}(?: \p{L}(?!\S))+/gu, (run) => run.replace(/ /g, ''))
}

/** A company made from a typed or read name, as a save's `newCompany`. */
export function newCompanyNamed(name: string, url: string | null = null): NewCompany {
    return { name, url, phone: null, description: null, reviewsUrl: null, reviewsRating: null }
}

export function companyNameKey(name: string): string {
    let key = joinInitials(
        name
            .toLowerCase()
            .replace(/&/g, ' and ')
            .replace(/[^\p{L}\p{N}]+/gu, ' ')
            .trim(),
    )
    while (LEGAL_SUFFIX.test(key)) key = key.replace(LEGAL_SUFFIX, '')
    return key
}

/** Two optional names for one company; no name matches only no name. */
export const sameCompanyName = (a: string | null, b: string | null) =>
    companyNameKey(a ?? '') === companyNameKey(b ?? '')

export function findCompanyByName<T extends { name: string }>(
    companies: T[],
    name: string,
): T | null {
    const key = companyNameKey(name)
    if (!key) return null
    return companies.find((company) => companyNameKey(company.name) === key) ?? null
}
