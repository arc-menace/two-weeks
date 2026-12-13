// Matching a company to its SEC filer and reading the filer's record. No node, so the site's
// lookup demo runs the same rules as the app; the requests are in registries.ts.
import { companyNameKey } from '../../shared/companyName'
import type { SecProfile } from '../../shared/companyProfile'
import { isObj, list, onHost, str } from './values'

export type TickerRow = { cik: number; ticker: string; title: string }

// Wikidata's labels for the exchanges EDGAR lists. A ticker elsewhere ("Euronext Paris:AIR") is
// another market's symbol: Airbus's AIR is AAR Corp's on NYSE.
const US_EXCHANGE =
    /^(?:new york stock exchange|nyse(?: american| arca)?|nasdaq(?: stock market)?)$/i

/** EDGAR's company_tickers.json as rows, or null when it isn't the table. */
export function tickerRows(data: unknown): TickerRow[] | null {
    if (!isObj(data)) return null
    const rows = Object.values(data).flatMap((row) =>
        isObj(row) && typeof row.cik_str === 'number' && typeof row.ticker === 'string'
            ? [{ cik: row.cik_str, ticker: row.ticker, title: String(row.title) }]
            : [],
    )
    return rows.length ? rows : null
}

/** A company's SEC filer: its id zero-padded as EDGAR's urls want it, and how it was matched. */
export type Filer = { cik: string; byTicker: boolean }

const filer = (cik: number, byTicker: boolean): Filer => ({
    cik: String(cik).padStart(10, '0'),
    byTicker,
})

export const filerUrl = (found: Filer) => `https://data.sec.gov/submissions/CIK${found.cik}.json`

/** By a US-listed ticker ("Nasdaq:AAPL" -> "AAPL"), else by a unique exact name. */
export function findFiler(rows: TickerRow[], tickers: string[], names: string[]): Filer | null {
    const symbols = new Set(
        tickers.flatMap((t) => {
            const [exchange, symbol] = t.split(':')
            return symbol && US_EXCHANGE.test(exchange!.trim()) ? [symbol.trim().toUpperCase()] : []
        }),
    )
    const byTicker = rows.find((row) => symbols.has(row.ticker.toUpperCase()))
    if (byTicker) return filer(byTicker.cik, true)
    const keys = new Set(names.map(companyNameKey).filter(Boolean))
    const ciks = new Set(
        rows.filter((row) => keys.has(companyNameKey(row.title))).map((r) => r.cik),
    )
    return ciks.size === 1 ? filer([...ciks][0]!, false) : null
}

function secAddress(value: unknown): string | null {
    if (!isObj(value)) return null
    const parts = [
        str(value.city),
        str(value.stateOrCountryDescription) ?? str(value.stateOrCountry),
    ]
    return parts.filter(Boolean).join(', ') || null
}

/** The filer's submissions record (the body at filerUrl), or null when it isn't this company. */
export function secProfile(data: unknown, found: Filer, host: string): SecProfile | null {
    if (!isObj(data)) return null
    // A name alone could be a namesake, so it needs the filings to name this site. Most leave
    // the website blank, so most name matches are refused.
    const website = str(data.website)
    if (
        !found.byTicker &&
        !(website && onHost(/^https?:/.test(website) ? website : `https://${website}`, host))
    )
        return null

    const fye = str(data.fiscalYearEnd)
    const addresses = isObj(data.addresses) ? data.addresses : {}
    return {
        cik: found.cik,
        name: str(data.name) ?? '',
        industry: str(data.sicDescription),
        sic: str(data.sic),
        tickers: list(data.tickers).flatMap((t) => str(t) ?? []),
        exchanges: list(data.exchanges).flatMap((e) => str(e) ?? []),
        incorporatedIn: str(data.stateOfIncorporationDescription),
        address: secAddress(addresses.business),
        fiscalYearEnd: fye && /^\d{4}$/.test(fye) ? `${fye.slice(0, 2)}-${fye.slice(2)}` : null,
        filerCategory: str(data.category),
    }
}
