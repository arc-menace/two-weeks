// The logo of a company the Add modal hasn't created yet, for showing beside the name it read.
// Nothing goes into the image store until the company exists; the bytes are held a few minutes
// so the lookup Add runs on the new company (ResolveCompanyLogo) takes them instead of scraping
// the same site again.
import { companyPlatformOf } from '../../shared/companyPlatform'
import { toSiteUrl } from '../../shared/externalLink'
import { imageDataUrl, sniffImageExtension } from './imageStore'
import { lookUpSiteIcon } from './siteIcon'

const HOLD_MS = 10 * 60_000
// A handful of pastes in one sitting; each is at most the 2MB scrape cap.
const MAX_HELD = 8

const held = new Map<string, { bytes: Uint8Array; at: number }>()

// The same site typed with or without a trailing slash is one entry.
const keyOf = (rawUrl: string | null) => toSiteUrl(rawUrl)?.toString() ?? null

/** A data URL of the site's icon, or null when it has none. Never throws. */
export async function PreviewCompanyLogo(rawUrl: string): Promise<string | null> {
    const key = keyOf(rawUrl)
    // A platform's icon is the platform's, not the company's (as ResolveCompanyLogo).
    if (!key || companyPlatformOf(rawUrl)) return null

    const bytes = held.get(key)?.bytes ?? (await lookUpSiteIcon(key)).bytes
    const ext = bytes && sniffImageExtension(bytes)
    if (!bytes || !ext) return null

    held.delete(key)
    held.set(key, { bytes, at: Date.now() })
    // Oldest first, so the one just set survives.
    for (const old of held.keys()) {
        if (held.size <= MAX_HELD) break
        held.delete(old)
    }
    return imageDataUrl(bytes, ext)
}

/** The bytes a recent preview of this site fetched, handed over once. */
export function takePreviewedLogo(rawUrl: string | null): Uint8Array | null {
    const key = keyOf(rawUrl)
    const entry = key ? held.get(key) : undefined
    if (!key || !entry) return null
    held.delete(key)
    return Date.now() - entry.at <= HOLD_MS ? entry.bytes : null
}
