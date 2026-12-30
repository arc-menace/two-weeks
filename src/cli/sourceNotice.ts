// The note that sends a CLI run from source to the shipped one. It comes beside the answer, never in it, and
// can't fail the call. See docs/cli.md.
import type { AppFlavor } from '../rpc/paths'
import { SHIPPED_VERSION } from './build'
import type { Connection } from './connection'

/** The app's note for a CLI run from source against an install; null for any other pairing. */
export async function sourceNotice(
    app: Connection,
    flavor: AppFlavor,
    shipped = SHIPPED_VERSION !== null,
): Promise<string | null> {
    if (shipped || flavor !== 'packaged') return null
    try {
        return (await app.status()).officialCli ?? null
    } catch {
        return null
    }
}
