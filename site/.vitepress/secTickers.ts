import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

const SEC_TICKER_URL = 'https://www.sec.gov/files/company_tickers.json'
// Every install would otherwise pull this from sec.gov daily under the project's contact.
const MIRROR_PATH = 'data/sec/company_tickers.json'
// The real table has ~10,000 filers; far fewer is a block page or a broken file.
const MIN_ROWS = 1000

/** Copies EDGAR's ticker table into the build. In CI a failure fails the build, so the deployed
 *  copy stays; a local build without the network just goes without. */
export async function mirrorSecTickers(outDir: string) {
    try {
        const response = await fetch(SEC_TICKER_URL, {
            headers: { 'user-agent': 'two-weeks-site contact@two-weeks.net' },
            signal: AbortSignal.timeout(30_000),
        })
        if (!response.ok) throw new Error(`${SEC_TICKER_URL}: ${response.status}`)
        const body = await response.text()
        const data: unknown = JSON.parse(body)
        const rows = typeof data === 'object' && data ? Object.values(data) : []
        const valid = rows.filter(
            (row) => typeof row?.cik_str === 'number' && typeof row?.ticker === 'string',
        )
        if (valid.length < MIN_ROWS) throw new Error(`only ${valid.length} filers`)
        const file = path.join(outDir, MIRROR_PATH)
        await mkdir(path.dirname(file), { recursive: true })
        await writeFile(file, body)
    } catch (error) {
        if (process.env.CI) throw error
        console.warn(`No SEC ticker mirror in this build: ${(error as Error).message}`)
    }
}
