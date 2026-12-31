// The CLI's commands over a real socket and a real migrated database, so they
// run through the same handlers the window uses. Organized by what a user or
// agent relies on: which applications a list shows, what an add creates and
// cleans up, and what a timeline step copies from its preset.
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtemp } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addApp, listApps, setFavorite, showApp } from '../../../src/cli/commands/apps'
import { addStep } from '../../../src/cli/commands/steps'
import { CliError, connect, type Connection } from '../../../src/cli/connection'
import type { ApplicationTracker, ApplicationTrackerStatus, Company } from '../../../src/models'
import { day } from '../../../src/cli/format'
import { configureSiteQueue } from '../../../src/main/http'
import { startRpcServer, type RpcServer } from '../../../src/rpc/server'
import { setupTestDb, testDir } from '../helpers/db'
import {
    isoDaysFromNow,
    makeApplicationStatusOption,
    makeApplicationTracker,
    makeApplicationTrackerStatus,
    makeCompany,
    makeJobListing,
    makeJobSearch,
    makeUser,
} from '../helpers/factories'
import { compareStatuses } from '../../../src/shared/applicationStatus'

setupTestDb()

let server: RpcServer
let app: Connection
let pages: Server | null = null

beforeEach(async () => {
    const userData = await mkdtemp(path.join(testDir(), 'userData-'))
    server = await startRpcServer(userData, {
        status: vi.fn(),
        showWindow: vi.fn(),
        quit: vi.fn(),
        onActivity: vi.fn(),
    })
    vi.stubEnv('TWOWEEKS_USER_DATA', userData)
    app = (await connect('dev', true)).connection
})

afterEach(async () => {
    app.close()
    await server.close()
    vi.unstubAllEnvs()
    if (pages) {
        pages.closeAllConnections()
        await new Promise<void>((resolve) => pages!.close(() => resolve()))
        pages = null
    }
})

/** A local page for `--url`, so the parse never leaves the machine. */
async function servePage(html: string) {
    pages = createServer((_req, res) => {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
        res.end(html)
    })
    await new Promise<void>((resolve) => pages!.listen(0, '127.0.0.1', resolve))
    return `http://127.0.0.1:${(pages.address() as AddressInfo).port}/jobs/1`
}

const jobPostingPage = (posting: Record<string, unknown>) =>
    `<html><head><script type="application/ld+json">${JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'JobPosting',
        ...posting,
    })}</script></head><body><p>Apply now</p></body></html>`

async function failure(run: () => Promise<unknown>): Promise<CliError> {
    try {
        await run()
    } catch (err) {
        if (err instanceof CliError) return err
        throw err
    }
    throw new Error('expected a CliError')
}

/** An application in `jobSearchId` with a listing at `companyId`. */
async function application(
    jobSearchId: string,
    title: string,
    extra: { companyId?: string; favorite?: boolean; daysAgo?: number } = {},
) {
    const at = isoDaysFromNow(-(extra.daysAgo ?? 1))
    const listing = await makeJobListing({
        jobTitle: title,
        companyId: extra.companyId ?? null,
        objectCreated: at,
    })
    return makeApplicationTracker({
        jobSearchId,
        jobListingId: listing.id,
        favorite: extra.favorite ?? false,
        objectCreated: at,
    })
}

/** The real connection, except that creating an application is refused. */
function refusingCreate(): Connection {
    const call = app.call.bind(app) as (channel: string, ...params: unknown[]) => Promise<unknown>
    return {
        call: (channel: string, ...params: unknown[]) =>
            channel === 'applicationTracker:create'
                ? Promise.reject(new CliError('refused'))
                : call(channel, ...params),
    } as unknown as Connection
}

const titles = (output: { data: unknown }) =>
    (output.data as { title: string }[]).map((row) => row.title)

describe('which applications a list shows', () => {
    it("shows the user's current search by default", async () => {
        const current = await makeJobSearch({ name: 'Current' })
        const other = await makeJobSearch({ name: 'Other' })
        await makeUser({ activeJobSearchId: current.id })
        await application(current.id, 'In current')
        await application(other.id, 'In other')

        expect(titles(await listApps(app, {}))).toEqual(['In current'])
    })

    it('falls back to the newest open search when none is picked', async () => {
        await makeUser()
        const finished = await makeJobSearch({
            startDate: isoDaysFromNow(-5),
            endDate: isoDaysFromNow(-1),
        })
        const open = await makeJobSearch({ startDate: isoDaysFromNow(-60) })
        await application(finished.id, 'Finished')
        await application(open.id, 'Open')

        expect(titles(await listApps(app, {}))).toEqual(['Open'])
    })

    it('takes a search by name in any case, or by id prefix, or all of them', async () => {
        const nurse = await makeJobSearch({ name: 'Nurse' })
        const lawyer = await makeJobSearch({ name: 'Lawyer' })
        await makeUser({ activeJobSearchId: nurse.id })
        await application(nurse.id, 'RN')
        await application(lawyer.id, 'Associate')

        expect(titles(await listApps(app, { search: 'lawyer' }))).toEqual(['Associate'])
        expect(titles(await listApps(app, { search: lawyer.id.slice(0, 6) }))).toEqual([
            'Associate',
        ])
        expect(titles(await listApps(app, { all: true })).sort()).toEqual(['Associate', 'RN'])
    })

    it('filters by current status in any case, and by star', async () => {
        const search = await makeJobSearch()
        await makeUser({ activeJobSearchId: search.id })
        const applied = await application(search.id, 'Applied one', { favorite: true })
        await makeApplicationTrackerStatus({
            applicationTrackerId: applied.id,
            status: 'Applied',
            completed: true,
        })
        const rejected = await application(search.id, 'Rejected one')
        await makeApplicationTrackerStatus({
            applicationTrackerId: rejected.id,
            status: 'Rejected',
            kind: 'rejected',
            completed: true,
        })

        expect(titles(await listApps(app, { status: ['REJECTED'] }))).toEqual(['Rejected one'])
        expect(titles(await listApps(app, { favorites: true }))).toEqual(['Applied one'])
    })

    it('puts the most recently updated first', async () => {
        const search = await makeJobSearch()
        await makeUser({ activeJobSearchId: search.id })
        await application(search.id, 'Old', { daysAgo: 9 })
        await application(search.id, 'New', { daysAgo: 1 })
        await application(search.id, 'Middle', { daysAgo: 4 })

        expect(titles(await listApps(app, {}))).toEqual(['New', 'Middle', 'Old'])
    })

    it('says to open the app when there is no search yet', async () => {
        await makeUser()
        const err = await failure(() => listApps(app, {}))
        expect(err.message).toContain('no job search')
    })

    it('prints a table of id, star, title, company, status and last update', async () => {
        const search = await makeJobSearch()
        await makeUser({ activeJobSearchId: search.id })
        const company = await makeCompany({ name: 'Initech' })
        const starred = await application(search.id, 'Starred', {
            companyId: company.id,
            favorite: true,
        })
        const plain = await application(search.id, 'Plain', { daysAgo: 3 })
        await makeApplicationTrackerStatus({
            applicationTrackerId: starred.id,
            status: 'Applied',
            completed: true,
        })

        const cells = (await listApps(app, {})).text.split('\n').map((line) => line.split(/ {2,}/))
        expect(cells[0]).toEqual(['ID', 'TITLE', 'COMPANY', 'STATUS', 'PAY', 'UPDATED'])
        expect(cells[1]).toEqual([
            starred.id.slice(0, 8),
            '★',
            'Starred',
            'Initech',
            'Applied',
            expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        ])
        expect(cells[2]).toEqual([
            plain.id.slice(0, 8),
            'Plain',
            expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        ])
    })

    it('says when no application matches', async () => {
        const search = await makeJobSearch()
        await makeUser({ activeJobSearchId: search.id })
        expect((await listApps(app, {})).text).toBe('No applications.')
    })
})

describe('adding an application', () => {
    let searchId: string
    beforeEach(async () => {
        searchId = (await makeJobSearch({ name: 'Current' })).id
        await makeUser({ activeJobSearchId: searchId })
    })

    const trackers = () => app.call('applicationTracker:getAll')
    const companies = () => app.call('company:getAll')

    it('picks an existing company by name, ignoring case and legal suffix', async () => {
        const acme = await makeCompany({ name: 'Acme Corp' })
        await addApp(app, { title: 'Engineer', company: 'ACME, Inc.' })

        const [tracker] = await trackers()
        expect(tracker?.jobListing.company?.id).toBe(acme.id)
        expect(await companies()).toHaveLength(1)
    })

    it('makes a company when none matches', async () => {
        const output = await addApp(app, { title: 'Engineer', company: 'Initech' })
        const [tracker] = await trackers()
        expect(tracker?.jobListing.company?.name).toBe('Initech')
        expect(output.text).toBe(`Added ${tracker!.id.slice(0, 8)}  Engineer — Initech  to Current`)
    })

    it('deletes the company it made when the application cannot be made', async () => {
        await makeCompany({ name: 'Already here' })

        await failure(() => addApp(refusingCreate(), { title: 'Engineer', company: 'Initech' }))
        expect((await companies()).map((c: Company) => c.name)).toEqual(['Already here'])
    })

    it('leaves an existing company alone when the application cannot be made', async () => {
        await makeCompany({ name: 'Initech' })

        await failure(() => addApp(refusingCreate(), { title: 'Engineer', company: 'Initech' }))
        expect(await companies()).toHaveLength(1)
    })

    it('starts at Saved, now, without --applied', async () => {
        const before = Date.now()
        await addApp(app, { title: 'Engineer' })
        const [tracker] = await trackers()
        expect(tracker?.statuses.map((s: ApplicationTrackerStatus) => s.kind)).toEqual(['saved'])
        expect(tracker?.statuses[0]?.eventDate?.getTime()).toBeGreaterThanOrEqual(before)
    })

    it('saves the origin by label or as given, and none without one', async () => {
        for (const origin of ['Online job board', 'Union hall', undefined])
            await addApp(app, { title: 'Engineer', origin })
        const origins = (await app.call('applicationTracker:getAll')).map((t) => t.origin)
        expect(origins).toHaveLength(3)
        expect(origins).toEqual(expect.arrayContaining(['jobBoard', 'Union hall', null]))
    })

    it('adds Saved then Applied on --date with --applied, and says so', async () => {
        const output = await addApp(app, { title: 'Engineer', applied: true, date: '2026-01-05' })
        const [tracker] = await trackers()
        const steps = [...tracker!.statuses].sort(compareStatuses)
        expect(steps.map((s) => [s.kind, s.eventDate])).toEqual([
            ['saved', new Date(2026, 0, 5)],
            ['applied', new Date(2026, 0, 5)],
        ])
        expect(output.text).toMatch(/to Current, applied 2026-01-05$/)
    })

    it('dates Saved on --date without --applied', async () => {
        await addApp(app, { title: 'Engineer', date: '2026-01-05' })
        const [tracker] = await trackers()
        expect(tracker?.statuses.map((s: ApplicationTrackerStatus) => s.eventDate)).toEqual([
            new Date(2026, 0, 5),
        ])
    })

    it('refuses a --date after today before making anything', async () => {
        const now = new Date()
        const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
        const err = await failure(() =>
            addApp(app, {
                title: 'Engineer',
                company: 'Initech',
                applied: true,
                date: day(tomorrow),
            }),
        )
        expect(err.exitCode).toBe(2)
        expect(err.message).toBe("That date hasn't happened yet")
        expect(await trackers()).toHaveLength(0)
        expect(await companies()).toHaveLength(0)
    })

    it('needs a url or a title', async () => {
        const err = await failure(() => addApp(app, { company: 'Initech' }))
        expect(err.exitCode).toBe(2)
    })

    it('goes into the named search instead of the current one', async () => {
        const other = await makeJobSearch({ name: 'Other' })
        await addApp(app, { title: 'Engineer', search: 'Other' })
        const [tracker] = await trackers()
        expect(tracker?.jobSearchId).toBe(other.id)
    })

    it('fills the listing from the page at --url', async () => {
        const url = await servePage(
            jobPostingPage({
                title: 'Platform Engineer',
                hiringOrganization: { '@type': 'Organization', name: 'Initech LLC' },
                description: '<p>Build the platform.</p>',
            }),
        )
        await addApp(app, { url })

        const [tracker] = await trackers()
        expect(tracker?.jobListing.jobTitle).toBe('Platform Engineer')
        expect(tracker?.jobListing.jobListingUrl).toBe(url)
        expect(tracker?.jobListing.company?.name).toBe('Initech LLC')
        expect(await app.call('jobListing:getDescription', tracker!.jobListing.id)).toContain(
            'Build the platform.',
        )
    })

    it('still adds a link an application already has, naming that one (sc-803)', async () => {
        const url = await servePage(jobPostingPage({ title: 'Platform Engineer' }))
        const first = (await addApp(app, { url })).data as {
            id: string
            duplicateOf: string | null
        }
        expect(first.duplicateOf).toBeNull()

        const again = await addApp(app, { url: `${url}?utm_source=x` })
        expect(again.data).toMatchObject({ duplicateOf: first.id })
        expect(again.text).toContain(
            `\nThat link was already added: ${first.id.slice(0, 8)}  Platform Engineer`,
        )

        await makeJobSearch({ name: 'Next' })
        const other = await addApp(app, { url, search: 'Next' })
        expect(other.text).toContain('\nThat link was already added in Current: ')
        expect(await trackers()).toHaveLength(3)
    })

    it("looks up the logo of a company it makes with the page's site", async () => {
        const url = await servePage(
            jobPostingPage({
                title: 'Platform Engineer',
                hiringOrganization: {
                    '@type': 'Organization',
                    name: 'Initech',
                    url: 'https://initech.example',
                },
            }),
        )
        // Stands in for the lookup, which would otherwise fetch the real site.
        const call = app.call.bind(app) as (
            channel: string,
            ...params: unknown[]
        ) => Promise<unknown>
        const lookups: unknown[] = []
        const recording = {
            call: (channel: string, ...params: unknown[]) => {
                if (channel !== 'company:resolveLogo') return call(channel, ...params)
                lookups.push(params[0])
                return Promise.resolve(null)
            },
        } as unknown as Connection
        await addApp(recording, { url })

        const [company] = await app.call('company:getAll')
        expect(company?.url).toBe('https://initech.example')
        expect(lookups).toEqual([company?.id])
    })

    it('lets --title and --company win over the page', async () => {
        const url = await servePage(
            jobPostingPage({
                title: 'Platform Engineer',
                hiringOrganization: { '@type': 'Organization', name: 'Initech' },
            }),
        )
        await addApp(app, { url, title: 'Staff Engineer', company: 'Hooli' })

        const [tracker] = await trackers()
        expect(tracker?.jobListing.jobTitle).toBe('Staff Engineer')
        expect(tracker?.jobListing.company?.name).toBe('Hooli')
    })

    it('adds with --title when the page cannot be reached, and says so', async () => {
        const output = await addApp(app, { url: 'http://127.0.0.1:1/jobs/1', title: 'Engineer' })

        const [tracker] = await trackers()
        expect(tracker?.jobListing.jobTitle).toBe('Engineer')
        expect(tracker?.jobListing.jobListingUrl).toBe('http://127.0.0.1:1/jobs/1')
        expect(output.text).toContain("The page wasn't read: Couldn't reach that page")
    })

    it('fails on a page it cannot reach when there is no --title', async () => {
        const err = await failure(() => addApp(app, { url: 'http://127.0.0.1:1/jobs/1' }))
        expect(err.message).toBe("Couldn't reach that page")
        expect(await trackers()).toEqual([])
    })

    // covers CLI-8
    it('never reads a LinkedIn url, adding it only with --title', async () => {
        const url = 'https://www.linkedin.com/jobs/view/1'
        const reason = "LinkedIn's terms don't allow apps to read its listings automatically"
        expect((await failure(() => addApp(app, { url }))).message).toBe(reason)
        expect(await trackers()).toEqual([])

        const output = await addApp(app, { url, title: 'Engineer' })
        expect(output.text).toContain(`The page wasn't read: ${reason}`)
        expect((await trackers())[0]?.jobListing.jobListingUrl).toBe(url)
    })

    it('refuses a url that is not a web address', async () => {
        const err = await failure(() => addApp(app, { url: 'file:///etc/hosts', title: 'X' }))
        expect(err.exitCode).toBe(2)
        expect(await trackers()).toEqual([])
    })

    it('asks for --title when the page has none', async () => {
        const url = await servePage('<html><body><p>Nothing here</p></body></html>')
        const err = await failure(() => addApp(app, { url }))
        expect(err.message).toContain('--title')
        expect(await trackers()).toEqual([])
    })

    describe('a site that limits requests (sc-463)', () => {
        /** Like some boards: a request sooner than `minGapMs` after the last one gets a 429. */
        async function serveLimited(minGapMs: number, retryAfter = '30') {
            const arrived: number[] = []
            const page = jobPostingPage({ title: 'Platform Engineer' })
            pages = createServer((_req, res) => {
                const last = arrived.at(-1)
                arrived.push(Date.now())
                if (last !== undefined && Date.now() - last < minGapMs) {
                    res.writeHead(429, { 'retry-after': retryAfter })
                    return res.end()
                }
                res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
                res.end(page)
            })
            await new Promise<void>((resolve) => pages!.listen(0, '127.0.0.1', resolve))
            const port = (pages.address() as AddressInfo).port
            return { url: (n: number) => `http://127.0.0.1:${port}/jobs/${n}`, arrived, port }
        }

        it('spaces quick adds to one host instead of being limited', async () => {
            configureSiteQueue({ pageSpacingMs: 100 })
            const site = await serveLimited(50)
            const adds = Array.from({ length: 10 }, (_, n) => addApp(app, { url: site.url(n) }))
            await Promise.all(adds)
            expect(await trackers()).toHaveLength(10)
            expect(site.arrived).toHaveLength(10)
        })

        it('fails with the host and the wait, adding nothing even with --title', async () => {
            const site = await serveLimited(Infinity)
            await addApp(app, { url: site.url(1) })
            const err = await failure(() => addApp(app, { url: site.url(2), title: 'Engineer' }))
            expect(err.kind).toBe('rateLimited')
            expect(err.details).toEqual({ host: `127.0.0.1:${site.port}`, retryAfterMs: 30_000 })
            expect(err.message).toBe(
                `127.0.0.1:${site.port} is limiting requests. Try again in 30 seconds.`,
            )
            expect(await trackers()).toHaveLength(1)
        })
    })
})

describe('adding a timeline step', () => {
    let tracker: { id: string }
    beforeEach(async () => {
        const search = await makeJobSearch()
        await makeUser({ activeJobSearchId: search.id })
        tracker = await application(search.id, 'Engineer')
        await makeApplicationStatusOption({
            status: 'Interview',
            kind: 'interview',
            icon: 'comments',
            color: '#3b82f6',
        })
        await makeApplicationStatusOption({ status: 'Applied', kind: 'applied' })
    })

    const steps = async () =>
        ((await app.call('applicationTracker:get', tracker.id)) as ApplicationTracker).statuses

    it("copies the preset's text, icon, color and kind, matching the name in any case", async () => {
        await addStep(app, tracker.id, 'interview', {})
        const [step] = await steps()
        expect(step).toMatchObject({
            status: 'Interview',
            icon: 'comments',
            color: '#3b82f6',
            kind: 'interview',
        })
    })

    it('dates the step today at local midnight unless given a date', async () => {
        await addStep(app, tracker.id, 'Applied', {})
        const dated = await addStep(app, tracker.id, 'Interview', { date: '2026-11-03' })
        expect(dated.text).toBe(
            `Interview on 2026-11-03 added to ${tracker.id.slice(0, 8)}  Engineer — no company`,
        )
        const today = new Date()
        const dates = (await steps()).map((s) => s.eventDate)
        expect(dates).toContainEqual(
            new Date(today.getFullYear(), today.getMonth(), today.getDate()),
        )
        expect(dates).toContainEqual(new Date(2026, 10, 3))
    })

    it('leaves done to the date unless told', async () => {
        await addStep(app, tracker.id, 'Applied', {})
        await addStep(app, tracker.id, 'Interview', { done: true })
        await addStep(app, tracker.id, 'Interview', { notDone: true, title: 'Second round' })
        const completed = Object.fromEntries(
            (await steps()).map((s) => [s.title ?? s.status, s.completed]),
        )
        expect(completed).toEqual({ Applied: null, Interview: true, 'Second round': false })
    })

    it('refuses --done with --not-done', async () => {
        const err = await failure(() =>
            addStep(app, tracker.id, 'Applied', { done: true, notDone: true }),
        )
        expect(err.exitCode).toBe(2)
        expect(await steps()).toEqual([])
    })

    it('lists the statuses when the name is not one of them', async () => {
        const err = await failure(() => addStep(app, tracker.id, 'Coffee chat', {}))
        expect(err.message).toContain('Interview, Applied')
        expect(await steps()).toEqual([])
    })

    it('takes the application by id prefix', async () => {
        await addStep(app, tracker.id.slice(0, 6), 'Applied', {})
        expect(await steps()).toHaveLength(1)
    })
})

describe('stars and details', () => {
    let tracker: { id: string }
    beforeEach(async () => {
        const search = await makeJobSearch()
        await makeUser({ activeJobSearchId: search.id })
        tracker = await application(search.id, 'Engineer', {
            companyId: (await makeCompany({ name: 'Initech' })).id,
        })
    })

    it('stars and unstars', async () => {
        const starred = await setFavorite(app, tracker.id, true)
        expect(starred.text).toBe(`Starred ${tracker.id.slice(0, 8)}  Engineer — Initech`)
        expect((await app.call('applicationTracker:get', tracker.id))?.favorite).toBe(true)
        const unstarred = await setFavorite(app, tracker.id, false)
        expect(unstarred.text).toBe(`Unstarred ${tracker.id.slice(0, 8)}  Engineer — Initech`)
        expect((await app.call('applicationTracker:get', tracker.id))?.favorite).toBe(false)
    })

    it('shows the whole application, timeline included', async () => {
        await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            status: 'Applied',
            eventDate: new Date(2026, 9, 3).toISOString(),
            completed: true,
        })
        const output = await showApp(app, tracker.id.slice(0, 8))
        expect((output.data as ApplicationTracker).id).toBe(tracker.id)
        expect(output.text).toContain('Engineer — Initech')
        expect(output.text).toContain('✓ 2026-10-03  Applied')
    })
})
