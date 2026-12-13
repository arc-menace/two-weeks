// Resolves a company's MX and TXT records with the system resolver; dnsRecords.ts reads them.
import { resolveMx, resolveTxt } from 'node:dns/promises'
import type { DnsProfile } from '../../shared/companyProfile'
import { dnsProfile } from './dnsRecords'

// The resolver's "no such records" answers; ETIMEOUT, ECONNREFUSED or SERVFAIL are failures.
const NO_RECORDS = new Set(['ENODATA', 'ENOTFOUND'])

const orEmpty =
    <T>(empty: T) =>
    (err: unknown): T => {
        if (NO_RECORDS.has((err as NodeJS.ErrnoException | null)?.code ?? '')) return empty
        throw err
    }

/** A domain with no MX or TXT records is an answer; a resolver failure throws, so the source is
 *  recorded as an error rather than cached as having none. */
export async function readDns(host: string): Promise<DnsProfile | null> {
    const [mx, txt] = await Promise.all([
        resolveMx(host).catch(orEmpty([])),
        resolveTxt(host).catch(orEmpty<string[][]>([])),
    ])
    return dnsProfile(
        mx,
        txt.map((chunks) => chunks.join('')),
    )
}
