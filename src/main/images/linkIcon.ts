// The icon beside a profile link. Not stored: a link is an entry in the user's JSON with no id
// for the image store to own a file by, and the renderer holds the answer for the session.
import { toSiteUrl } from '../../shared/externalLink'
import { imageDataUrl, sniffImageExtension } from './imageStore'
import { lookUpSiteIcon } from './siteIcon'

/** A data URL of the icon of the link's site, or null when it has none. Never throws. */
export async function GetLinkIcon(rawUrl: string): Promise<string | null> {
    // The site's home, not the link: a profile page (linkedin.com/in/...) is often behind a
    // sign-in wall, where the homepage still names the icon.
    const origin = toSiteUrl(rawUrl)?.origin
    if (!origin) return null
    const { bytes } = await lookUpSiteIcon(origin)
    const ext = bytes && sniffImageExtension(bytes)
    if (!bytes || !ext) return null
    return imageDataUrl(bytes, ext)
}
