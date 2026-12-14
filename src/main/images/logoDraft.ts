// Logos the Logo modal shows but hasn't saved. Nothing reaches the image store until Done
// (SaveCompanyLogo), so Cancel leaves no file behind and the saved logo untouched.
import { randomUUID } from 'node:crypto'
import type { CompanyLogoSource } from '../../models'
import type { CompanyLogoDraft } from '../../shared/companyLogo'
import type { ImageExtension } from '../../shared/imageAsset'
import { imageDataUrl } from './imageStore'

// Long enough to sit on an open modal; a few, since each can be the 8MB pick cap.
const HOLD_MS = 30 * 60_000
const MAX_HELD = 4

/** How the modal got it, for the usage event; `source` only tells the site from the user. */
export type LogoDraftVia = 'lookup' | 'file' | 'dropped'

const held = new Map<
    string,
    {
        companyId: string
        bytes: Uint8Array
        source: CompanyLogoSource
        via: LogoDraftVia
        at: number
    }
>()

/** Keeps checked image bytes and returns the token and data URL the modal shows. */
export function holdLogoDraft(
    companyId: string,
    bytes: Uint8Array,
    ext: ImageExtension,
    source: CompanyLogoSource,
    via: LogoDraftVia,
): CompanyLogoDraft {
    const token = randomUUID()
    held.set(token, { companyId, bytes, source, via, at: Date.now() })
    // Oldest first, so the one just set survives.
    for (const old of held.keys()) {
        if (held.size <= MAX_HELD) break
        held.delete(old)
    }
    return { token, src: imageDataUrl(bytes, ext), source }
}

/** The draft's bytes, or null when it expired or names another company. Kept until
 *  dropLogoDraft, so a save that fails can be retried with the same token. */
export function heldLogoDraft(companyId: string, token: string) {
    const entry = held.get(token)
    if (!entry || entry.companyId !== companyId) return null
    if (Date.now() - entry.at > HOLD_MS) {
        held.delete(token)
        return null
    }
    return entry
}

/** Forgets a draft once it is saved. */
export function dropLogoDraft(token: string) {
    held.delete(token)
}
