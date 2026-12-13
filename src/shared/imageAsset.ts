// The owner-agnostic half of the image store: the asset scheme, the accepted
// types and caps, and the monogram fallback. Company logos and contact photos
// both build on it; what is specific to a logo stays in companyLogo.ts.
//
// Shared between main (which writes the cache) and the renderer (which points
// <img> at it). Same import rules as ipcContract.ts: no electron, no node.

/**
 * Cached images are served over a custom scheme rather than file:// — the
 * renderer is sandboxed and has no file access, and routing through a
 * registered handler in main lets one place enforce that only basenames inside
 * the image directory can ever be read.
 *
 * Registered as standard + secure in main.ts, which also has to happen before
 * app 'ready'.
 */
export const IMAGE_ASSET_SCHEME = 'two-weeks-asset'
export const IMAGE_ASSET_HOST = 'image'

/** `<img :src="imageAssetSrc(fileName)">`. */
export function imageAssetSrc(fileName: string): string {
    return `${IMAGE_ASSET_SCHEME}://${IMAGE_ASSET_HOST}/${encodeURIComponent(fileName)}`
}

/**
 * Accepted image types, keyed by the extension the cache file gets. The bytes
 * are sniffed against `magic` rather than trusted from the source's extension
 * or Content-Type, both of which are attacker-controlled for a scraped icon.
 *
 * ICO is here because /favicon.ico is still the only icon a lot of sites have.
 * SVG has no magic number worth the name, so it is matched by its text prefix,
 * and it is only ever rendered through <img src>, where the browser refuses to
 * run script inside it — never inlined.
 */
export const IMAGE_TYPES = {
    png: { mime: 'image/png', magic: [0x89, 0x50, 0x4e, 0x47] },
    jpg: { mime: 'image/jpeg', magic: [0xff, 0xd8, 0xff] },
    gif: { mime: 'image/gif', magic: [0x47, 0x49, 0x46, 0x38] },
    webp: { mime: 'image/webp', magic: [0x52, 0x49, 0x46, 0x46] }, // 'RIFF'; ....WEBP checked separately
    ico: { mime: 'image/x-icon', magic: [0x00, 0x00, 0x01, 0x00] },
    svg: { mime: 'image/svg+xml', magic: null },
} as const

export type ImageExtension = keyof typeof IMAGE_TYPES

/**
 * What the logo and photo pickers offer. `jpeg` sits alongside `jpg` because
 * the dialog filters on the literal extension, so a file saved as `.jpeg` is
 * otherwise not even selectable.
 */
export const IMAGE_PICK_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif', 'ico'] as const

/**
 * The cap on a *scraped* image. This one is a defence: it bounds what a
 * stranger's web server can push at us for a picture shown at 40px.
 */
export const MAX_SCRAPED_IMAGE_BYTES = 2 * 1024 * 1024

/**
 * The cap on a file the user picked. Deliberately more generous than the scrape
 * cap, because the two exist for different reasons — nothing about a file the
 * user chose on purpose is untrusted the way a scraped one is, and a press-kit
 * PNG or a photo off a phone clears 2MB without being the wrong file. Still a
 * cap: the cache is not a place to keep a 50MB image.
 */
export const MAX_PICKED_IMAGE_BYTES = 8 * 1024 * 1024

/** Up to two letters for the fallback monogram: the first two capitals when
 *  the name has them ("GitHub" → GH), else initials of the first two words, or
 *  the first two letters of a single-word name. Punctuation never counts. */
export function monogramInitials(name: string): string {
    const capitals = name.match(/\p{Lu}/gu)
    if (capitals && capitals.length >= 2) return capitals[0] + capitals[1]
    const [first, second] = name
        .split(/\s+/)
        .map((word) => word.replace(/\p{P}/gu, ''))
        .filter(Boolean)
    if (!first) return '?'
    if (!second) return graphemes(first).slice(0, 2).join('').toUpperCase()
    return (graphemes(first)[0]! + graphemes(second)[0]!).toUpperCase()
}

const segmenter = new Intl.Segmenter()

/** User-perceived characters, so an emoji or accent is never cut in half. */
function graphemes(word: string): string[] {
    return Array.from(segmenter.segment(word), (s) => s.segment)
}

/** A stable hue per name, so the same name always gets the same monogram
 *  color across sessions and machines. */
export function monogramHue(name: string): number {
    let hash = 0
    for (const char of name) {
        hash = (hash * 31 + char.codePointAt(0)!) % 360
    }
    return hash
}
