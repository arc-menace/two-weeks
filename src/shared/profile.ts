// The user's own contact details, as a resume header shows them. Same import
// rules as ipcContract.ts: no electron, no node, no drizzle.
import { t } from '../i18n'
import type { ProfileLink } from '../models'
import { toSiteUrl } from './externalLink'

/** The labels the link field suggests. A picked one is saved as the user's own text, so they are
 *  translated where suggested; brand names read the same everywhere. */
export function profileLinkLabels(): string[] {
    return ['LinkedIn', 'GitHub', t('shared.profile.portfolio'), t('shared.profile.website')]
}

export const MAX_PROFILE_LINKS = 20

/** Trimmed, rows with no url dropped. Null when `value` is not a list of
 *  `{ label: string, url: string }` or holds more than MAX_PROFILE_LINKS. */
export function normalizeProfileLinks(value: unknown): ProfileLink[] | null {
    if (!Array.isArray(value)) return null
    const links: ProfileLink[] = []
    for (const row of value as unknown[]) {
        if (typeof row !== 'object' || row === null) return null
        const { label, url } = row as Record<string, unknown>
        if (typeof label !== 'string' || typeof url !== 'string') return null
        if (!url.trim()) continue
        links.push({ label: label.trim(), url: url.trim() })
    }
    return links.length > MAX_PROFILE_LINKS ? null : links
}

/** What a link reads as: its label, else the site's host. */
export function profileLinkText(link: ProfileLink): string {
    return link.label || toSiteUrl(link.url)?.hostname.replace(/^www\./, '') || link.url
}

export function isValidEmail(value: string) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}
