// Reading listing urls during import (sc-165): what fills, what the sheet keeps, a
// failed read, stop, per-host spacing and the 429 wait. A local node:http server answers,
// with timing shrunk so the backoff stays measurable; spacing runs on a fake clock and fetch instead.
import { writeFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { tm } from '../../../src/i18n'
import { GetAllApplicationTrackers } from '../../../src/main/handlers/applicationTrackerHandler'
import { GetJobListingDescription } from '../../../src/main/handlers/jobListingHandler'
import { CommitImport, PreviewImport } from '../../../src/main/import/applicationImport'
import { CloseImport } from '../../../src/main/import/session'
import {
    ReadImportListings,
    StopImportListings,
    type ListingTiming,
} from '../../../src/main/import/listingReads'
import { configureSiteQueue } from '../../../src/main/http'
import { setupTestDb, testDir } from '../helpers/db'
import { makeJobSearch } from '../helpers/factories'
import { openImport } from './openImport'

setupTestDb()

const TIMING: ListingTiming = { requestTimeoutMs: 2000 }

type Handler = (req: IncomingMessage, res: ServerResponse) => void
const servers: Server[] = []

async function serve(routes: Record<string, Handler>) {
    const hits: { path: string; at: number }[] = []
    const server = createServer((req, res) => {
        const path = new URL(req.url ?? '/', 'http://local').pathname
        hits.push({ path, at: Date.now() })
        const route = routes[path]
        if (route) return route(req, res)
        res.writeHead(404, { 'content-type': 'text/html' })
        res.end('<h1>Not found</h1>')
    })
    servers.push(server)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    return { origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, hits }
}

afterEach(async () => {
    await Promise.all(
        servers.splice(0).map((server) => {
            server.closeAllConnections()
            return new Promise<void>((resolve) => server.close(() => resolve()))
        }),
    )
})

const POSTING = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: 'Backend Engineer',
    description: '<p>Build the billing APIs.</p>',
    datePosted: '2026-09-01',
    jobLocationType: 'TELECOMMUTE',
    baseSalary: {
        '@type': 'MonetaryAmount',
        currency: 'USD',
        value: {
            '@type': 'QuantitativeValue',
            minValue: 100000,
            maxValue: 130000,
            unitText: 'YEAR',
        },
    },
}

const LISTING_HTML =
    `<html><head><script type="application/ld+json">${JSON.stringify(POSTING)}</script></head>` +
    '<body><h1>Backend Engineer</h1></body></html>'

const listing: Handler = (_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(LISTING_HTML)
}

type Row = string[]

async function importOf(rows: Row[]) {
    const file = path.join(testDir(), 'apps.csv')
    const csv = rows
        .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
        .join('\n')
    await writeFile(file, csv)
    const search = await makeJobSearch()
    const opened = await openImport(file, search.id)
    return { ...opened, choices: { ...opened.choices, readListings: true } }
}

const HEADER = ['Job title', 'Company', 'Listing URL', 'Pay', 'Description']

describe('filling from the listing', () => {
    it('fills the empty fields', async () => {
        const { origin } = await serve({ '/job': listing })
        const { token, choices } = await importOf([
            HEADER,
            ['Backend Engineer', 'Initech', `${origin}/job`, '', ''],
        ])

        const result = await ReadImportListings(token, choices, () => {}, TIMING)
        expect(result).toEqual({ total: 1, read: 1, failed: 0, stopped: false })
        const preview = await PreviewImport(token, choices)
        expect(tm(preview.rows[0]!.pay!)).toBe('$100,000–$130,000 / year')
        expect(preview.rows[0]!.warnings).toEqual([])

        await CommitImport(token, choices, [])
        const [tracker] = await GetAllApplicationTrackers()
        expect(tracker!.jobListing).toMatchObject({
            workplaceType: 'remote',
            datePosted: new Date(2026, 8, 1),
        })
        expect(await GetJobListingDescription(tracker!.jobListing.id)).toBe(
            'Build the billing APIs.',
        )
        expect(tracker!.jobListing.compensation?.items[0]).toMatchObject({
            kind: 'base',
            amountMin: 10_000_000,
            amountMax: 13_000_000,
            period: 'year',
        })
    })

    it('fills an empty travel and seniority on a row it reads, keeping the sheet values', async () => {
        const senior = {
            ...POSTING,
            title: 'Senior Backend Engineer',
            description: '<p>Build the billing APIs. Travel up to 25% of the time.</p>',
        }
        const page: Handler = (_req, res) => {
            res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
            res.end(
                `<html><head><script type="application/ld+json">${JSON.stringify(senior)}</script>` +
                    '</head><body><h1>Senior Backend Engineer</h1></body></html>',
            )
        }
        const { origin } = await serve({ '/job': page })
        const { token, choices } = await importOf([
            [...HEADER, 'Travel', 'Seniority'],
            ['A', 'Initech', `${origin}/job`, '', '', '', ''],
            ['B', 'Hooli', `${origin}/job`, '', '', '10%', 'Staff'],
        ])

        await ReadImportListings(token, choices, () => {}, TIMING)
        await CommitImport(token, choices, [])
        const listings = Object.fromEntries(
            (await GetAllApplicationTrackers()).map((t) => [t.jobListing.jobTitle, t.jobListing]),
        )
        expect(listings.A).toMatchObject({ travelPercent: 25, seniority: 'senior' })
        expect(listings.B).toMatchObject({ travelPercent: 10, seniority: 'staff' })
    })

    it("keeps the sheet's values", async () => {
        const { origin } = await serve({ '/job': listing })
        const { token, choices } = await importOf([
            HEADER,
            ['Backend Engineer', 'Initech', `${origin}/job`, '$90,000', 'From the sheet'],
        ])

        await ReadImportListings(token, choices, () => {}, TIMING)
        await CommitImport(token, choices, [])
        const [tracker] = await GetAllApplicationTrackers()
        expect(tracker!.jobListing).toMatchObject({ workplaceType: 'remote' })
        expect(await GetJobListingDescription(tracker!.jobListing.id)).toBe('From the sheet')
        expect(tracker!.jobListing.compensation?.items[0]).toMatchObject({ amountMax: 9_000_000 })
    })

    it('skips rows with nothing to fill', async () => {
        const { origin, hits } = await serve({ '/job': listing })
        const { token, choices } = await importOf([
            [...HEADER, 'Workplace', 'Date posted'],
            ['A', 'Initech', `${origin}/job`, '$90,000', 'Text', 'Onsite', '2026-09-01'],
        ])

        const result = await ReadImportListings(token, choices, () => {}, TIMING)
        expect(result.total).toBe(0)
        expect(hits).toEqual([])
    })

    it('ignores what was read when the choice is off', async () => {
        const { origin } = await serve({ '/job': listing })
        const { token, choices } = await importOf([
            HEADER,
            ['Backend Engineer', 'Initech', `${origin}/job`, '', ''],
        ])

        await ReadImportListings(token, choices, () => {}, TIMING)
        const preview = await PreviewImport(token, { ...choices, readListings: false })
        expect(preview.rows[0]!.pay).toBeNull()
    })

    // covers APPS-IMP-26
    it('flags a LinkedIn row with why it is not read', async () => {
        const sent = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('asked'))
        const { token, choices } = await importOf([
            HEADER,
            ['Engineer', 'Initech', 'https://www.linkedin.com/jobs/view/4430717030', '', ''],
        ])

        const result = await ReadImportListings(token, choices, () => {}, TIMING)
        expect(result).toEqual({ total: 1, read: 0, failed: 1, stopped: false })
        const preview = await PreviewImport(token, choices)
        expect(preview.rows[0]!.warnings.map(tm)).toEqual([
            "Listing not read: LinkedIn's terms don't allow apps to read its listings automatically",
        ])
        expect(sent).not.toHaveBeenCalled()
        sent.mockRestore()
    })

    it('flags a failed read and imports the row as the sheet had it', async () => {
        const { origin } = await serve({})
        const { token, choices } = await importOf([
            HEADER,
            ['Backend Engineer', 'Initech', `${origin}/gone`, '', ''],
        ])

        const result = await ReadImportListings(token, choices, () => {}, TIMING)
        expect(result).toEqual({ total: 1, read: 0, failed: 1, stopped: false })
        const preview = await PreviewImport(token, choices)
        expect(preview.rows[0]!.errors).toEqual([])
        expect(preview.rows[0]!.warnings.map(tm)).toEqual([
            'Listing not read: That page no longer exists',
        ])
        expect(await CommitImport(token, choices, [])).toMatchObject({ created: 1 })
    })
})

describe('running', () => {
    it('keeps what was read after a stop, and reads only the rest next time', async () => {
        const { origin, hits } = await serve({ '/a': listing, '/b': listing, '/c': listing })
        const { token, choices } = await importOf([
            HEADER,
            ...['a', 'b', 'c'].map((p) => [`Job ${p}`, 'Initech', `${origin}/${p}`, '', '']),
        ])

        const result = await ReadImportListings(
            token,
            choices,
            ({ done }) => {
                if (done === 1) void StopImportListings(token)
            },
            TIMING,
        )
        expect(result).toEqual({ total: 3, read: 1, failed: 0, stopped: true })
        const rows = (await PreviewImport(token, choices)).rows
        expect(rows.map((r) => r.pay !== null)).toEqual([true, false, false])

        hits.length = 0
        const rest = await ReadImportListings(token, choices, () => {}, TIMING)
        expect(rest).toEqual({ total: 3, read: 3, failed: 0, stopped: false })
        expect(hits.map((h) => h.path)).toEqual(['/b', '/c'])
    })

    it('stops the reads and lets the file go when the import closes', async () => {
        // Never answers, so only the close ends the read.
        const { origin, hits } = await serve({ '/slow': () => {} })
        const { token, choices } = await importOf([
            HEADER,
            ['Backend Engineer', 'Initech', `${origin}/slow`, '', ''],
        ])
        const run = ReadImportListings(token, choices, () => {}, TIMING)
        await vi.waitFor(() => expect(hits).toHaveLength(1))

        await CloseImport(token)

        await expect(run).resolves.toMatchObject({ read: 0, stopped: true })
        await expect(PreviewImport(token, choices)).rejects.toThrow('no longer open')
    })

    describe('spacing', () => {
        // A fake clock and fetch, so the gaps are exact rather than wall time under load
        async function threeOnOneHost() {
            const { token, choices } = await importOf([
                HEADER,
                ...['a', 'b', 'c'].map((p) => [
                    `Job ${p}`,
                    'Initech',
                    `https://careers.initech.test/${p}`,
                    '',
                    '',
                ]),
            ])
            const sent: number[] = []
            vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
                sent.push(Date.now())
                const headers = { 'content-type': 'text/html; charset=utf-8' }
                return Promise.resolve(new Response(LISTING_HTML, { headers }))
            })
            vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
            configureSiteQueue({ pageSpacingMs: 100 })
            const run = ReadImportListings(token, choices, () => {}, TIMING)
            const gaps = () => sent.slice(1).map((at, i) => at - sent[i]!)
            return { run, sent, gaps }
        }

        /** A ms at a time, so the reads' own awaits land between timers. */
        async function settle<T>(run: Promise<T>): Promise<T> {
            let settled = false
            run.then(
                () => (settled = true),
                () => (settled = true),
            )
            while (!settled) await vi.advanceTimersByTimeAsync(1)
            return run
        }

        afterEach(() => {
            vi.useRealTimers()
            vi.restoreAllMocks()
        })

        it('spaces requests to one host', async () => {
            const { run, gaps } = await threeOnOneHost()
            await settle(run)
            expect(gaps()).toEqual([100, 100])
        })

        it('counts the spacing from when a late request went out', async () => {
            const { run, sent, gaps } = await threeOnOneHost()
            await vi.advanceTimersByTimeAsync(99)
            expect(sent).toHaveLength(1)
            // A busy event loop: the clock moves on while the second request's timer can't fire
            vi.setSystemTime(Date.now() + 25)
            await settle(run)
            expect(gaps()).toEqual([125, 100])
        })
    })

    it('waits out a 429 and retries the row', async () => {
        let limited = 0
        const { origin, hits } = await serve({
            '/job': (req, res) => {
                if (limited++ < 2) {
                    res.writeHead(429, { 'retry-after': '0' })
                    return res.end()
                }
                listing(req, res)
            },
        })
        const { token, choices } = await importOf([
            HEADER,
            ['Backend Engineer', 'Initech', `${origin}/job`, '', ''],
        ])

        configureSiteQueue({ defaultHoldMs: 100 })
        const result = await ReadImportListings(token, choices, () => {}, TIMING)
        expect(result).toMatchObject({ read: 1, failed: 0 })
        expect(hits).toHaveLength(3)
        expect(hits[2]!.at - hits[1]!.at).toBeGreaterThanOrEqual(90)
    })
})
