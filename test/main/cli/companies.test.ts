// `companies` commands over a real socket and database, so writes go through the
// window's handlers. The site, logo and profile fetches are stubbed so nothing
// leaves the machine. Organized by what a user relies on: what a list and show
// print, what add and edit save, and that every delete's printed undo restores it.
import { mkdtemp, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    addCompany,
    addLocation,
    clearLogo,
    deleteCompany,
    deleteLocation,
    editCompany,
    editLocation,
    findLogo,
    listCompanies,
    refreshProfile,
    showCompany,
} from '../../../src/cli/commands/companies'
import { restore } from '../../../src/cli/commands/restore'
import { CliError, connect, type Connection } from '../../../src/cli/connection'
import { day, shortId } from '../../../src/cli/format'
import type { Values } from '../../../src/cli/spec'
import { readSite } from '../../../src/main/company/site'
import { lookupCompanyProfile } from '../../../src/main/company/profile'
import { lookUpSiteIcon } from '../../../src/main/images/siteIcon'
import { startRpcServer, type RpcServer } from '../../../src/rpc/server'
import { setupTestDb, testDir } from '../helpers/db'
import {
    buildCompanyProfile,
    makeApplicationTracker,
    makeCompany,
    makeCompanyLocation,
    makeContact,
    makeJobListing,
    makeJobSearch,
    makeUser,
} from '../helpers/factories'

vi.mock('../../../src/main/company/site', () => ({ readSite: vi.fn() }))
vi.mock('../../../src/main/images/siteIcon', () => ({ lookUpSiteIcon: vi.fn() }))
vi.mock('../../../src/main/company/profile', () => ({ lookupCompanyProfile: vi.fn() }))

setupTestDb()

let server: RpcServer
let app: Connection

beforeEach(async () => {
    vi.mocked(readSite).mockReset()
    vi.mocked(lookUpSiteIcon).mockReset().mockResolvedValue({ bytes: null, blocked: false })
    vi.mocked(lookupCompanyProfile)
        .mockReset()
        .mockImplementation((url) => Promise.resolve(buildCompanyProfile({ url })))
    const userData = await mkdtemp(path.join(testDir(), 'userData-'))
    server = await startRpcServer(userData, {
        status: vi.fn(),
        showWindow: vi.fn(),
        quit: vi.fn(),
        onActivity: vi.fn(),
    })
    vi.stubEnv('TWOWEEKS_USER_DATA', userData)
    app = (await connect('dev', true)).connection
    await makeUser()
})

afterEach(async () => {
    app.close()
    await server.close()
    vi.unstubAllEnvs()
})

async function failure(run: () => Promise<unknown>): Promise<CliError> {
    try {
        await run()
    } catch (err) {
        if (err instanceof CliError) return err
        throw err
    }
    throw new Error('expected a CliError')
}

/** Runs the argv a delete printed, as `two-weeks restore ...` would. */
function runRestore(argv: string[]) {
    const [, kind, id, ...rest] = argv
    const values: Values = {}
    for (let i = 0; i < rest.length; i += 2) values[rest[i]!.replace(/^--/, '')] = rest[i + 1]
    return restore(app, kind!, id!, values)
}

const restoreOf = (output: { data: unknown }) => (output.data as { restore: string[] }).restore

/** An application whose listing is at `companyId`, or listed by it as the agency. */
async function applicationAt(companyId: string, as: 'company' | 'hirer' = 'company') {
    const search = await makeJobSearch({ name: 'Spring' })
    const listing = await makeJobListing(as === 'company' ? { companyId } : { hirerId: companyId })
    return makeApplicationTracker({ jobSearchId: search.id, jobListingId: listing.id })
}

const listingCompany = async (trackerId: string) =>
    (await app.call('applicationTracker:get', trackerId))?.jobListing.company?.id ?? null

describe('what a list shows', () => {
    it('says so when there are no companies, or none match', async () => {
        expect((await listCompanies(app)).text).toBe('No companies yet.')
        await makeCompany({ name: 'Acme' })
        expect((await listCompanies(app, 'zzz')).text).toBe('No companies match "zzz".')
    })

    it('ranks a name match above a notes match and counts agency applications', async () => {
        const noted = await makeCompany({
            name: 'Initech',
            description: 'Rival of Globex',
            url: null,
        })
        const named = await makeCompany({ name: 'Globex', url: null })
        await applicationAt(named.id, 'hirer')

        const rows = (await listCompanies(app, 'globex')).data as {
            id: string
            applications: number
        }[]
        expect(rows.map((r) => r.id)).toEqual([named.id, noted.id])
        expect(rows[0]!.applications).toBe(1)
    })

    it('prints a table of id, name, website, rating and application count', async () => {
        const rated = await makeCompany({
            name: 'Acme',
            url: 'https://acme.com',
            reviewsRating: 38,
        })
        const bare = await makeCompany({ name: 'Bare', url: null })
        await applicationAt(rated.id)
        const cells = (await listCompanies(app)).text.split('\n').map((line) => line.split(/ {2,}/))
        expect(cells).toEqual([
            ['ID', 'NAME', 'WEBSITE', 'RATING', 'APPS'],
            [shortId(rated.id), 'Acme', 'https://acme.com', '3.8', '1'],
            [shortId(bare.id), 'Bare', '0'],
        ])
    })
})

describe('what show prints', () => {
    it('finds a company by name as the Add modal matches it, and by id prefix', async () => {
        const company = await makeCompany({ name: 'Acme' })
        expect(((await showCompany(app, 'acme inc')).data as { id: string }).id).toBe(company.id)
        expect(((await showCompany(app, company.id.slice(0, 6))).data as { id: string }).id).toBe(
            company.id,
        )
    })

    it('lists its applications, contacts and locations with short ids', async () => {
        const company = await makeCompany({ name: 'Acme' })
        const tracker = await applicationAt(company.id)
        const contact = await makeContact({ companyId: company.id })
        const location = await makeCompanyLocation({ companyId: company.id, label: 'HQ' })

        const { text } = await showCompany(app, company.id)
        expect(text).toContain(`  ${shortId(tracker.id)}  Software Engineer`)
        // Named from the searches, since the tracker carries only the id (sc-475).
        expect(text).toContain('(Spring)')
        expect(text).toContain(`  ${shortId(contact.id)}  Priya Shah`)
        expect(text).toContain(`  ${shortId(location.id)}  HQ  1 Main St, Bentonville, AR`)
    })

    it('prints its facts, None yet for empty lists, the profile and notes', async () => {
        const company = await makeCompany({
            name: 'Acme',
            url: null,
            phone: '(303) 555-0100',
            reviewsRating: 38,
            reviewsUrl: 'https://reviews.example/acme',
            description: 'Remote first.',
        })
        expect((await showCompany(app, company.id)).text).toBe(
            [
                'Acme',
                '',
                `id        ${company.id}`,
                'phone     (303) 555-0100',
                'rating    3.8 of 5',
                'reviews   https://reviews.example/acme',
                '',
                'Applications',
                '  None yet.',
                '',
                'Contacts',
                '  None yet.',
                '',
                'Locations',
                '  None yet.',
                '',
                'Profile',
                '  Add a website to look the company up.',
                '',
                'Notes',
                '',
                'Remote first.',
            ].join('\n'),
        )
    })
})

describe('what add saves', () => {
    it("names a company from the site's own name", async () => {
        vi.mocked(readSite).mockResolvedValue({
            site: { siteName: 'Acme Rockets Inc' },
        } as Awaited<ReturnType<typeof readSite>>)
        const output = await addCompany(app, { website: 'https://acme-rockets.com' })
        expect(output.text).toMatch(/^Added \w{8} {2}Acme Rockets Inc$/)
        const [company] = await app.call('company:getAll')
        expect(company).toMatchObject({ name: 'Acme Rockets Inc', url: 'https://acme-rockets.com' })
    })

    it("falls back to the host's name when the site can't be read", async () => {
        // What readSite gives for a homepage that doesn't load.
        vi.mocked(readSite).mockResolvedValue({ site: null } as Awaited<
            ReturnType<typeof readSite>
        >)
        await addCompany(app, { website: 'https://acme-rockets.com' })
        expect((await app.call('company:getAll'))[0]?.name).toBe('Acme Rockets')
    })

    it('needs a website or a name, and a website that is a web address', async () => {
        expect((await failure(() => addCompany(app, {}))).exitCode).toBe(2)
        const bad = await failure(() => addCompany(app, { website: 'not a site' }))
        expect([bad.exitCode, bad.message]).toEqual([2, 'That is not a web address'])
        expect(await app.call('company:getAll')).toEqual([])
    })

    it('refuses a name or a website host the user already has', async () => {
        const existing = await makeCompany({ name: 'Acme', url: 'https://www.acme.com/about' })
        const byName = await failure(() => addCompany(app, { name: 'ACME, Inc.' }))
        expect(byName.message).toBe(`Acme is already in your companies: ${shortId(existing.id)}`)
        await failure(() => addCompany(app, { name: 'Other', website: 'https://acme.com' }))
        expect(await app.call('company:getAll')).toHaveLength(1)
    })
})

describe('what edit saves', () => {
    it('saves a phone formatted, keeps it through other edits, and clears it when empty', async () => {
        const company = await makeCompany({ name: 'Acme' })
        const phone = async () => (await app.call('company:get', company.id))?.phone
        await editCompany(app, company.id, { phone: '3035550100' })
        expect(await phone()).toBe('(303) 555-0100')
        await editCompany(app, company.id, { rating: '3.8' })
        expect(await phone()).toBe('(303) 555-0100')
        await editCompany(app, company.id, { phone: '' })
        expect(await phone()).toBeNull()
    })

    it('reads a rating as the form does, dates it, and clears it', async () => {
        const company = await makeCompany({ name: 'Acme', url: null })
        const output = await editCompany(app, company.id, { rating: '3.8' })
        expect(output.text).toBe(`Updated ${shortId(company.id)}  Acme`)
        const rated = await app.call('company:get', company.id)
        expect(rated?.reviewsRating).toBe(38)
        expect(rated?.reviewsCheckedAt).toBeInstanceOf(Date)

        await editCompany(app, company.id, { rating: '' })
        expect((await app.call('company:get', company.id))?.reviewsRating).toBeNull()
    })

    it('refuses a rating out of range or not a number', async () => {
        const company = await makeCompany({ url: null })
        for (const rating of ['6', 'abc'])
            expect((await failure(() => editCompany(app, company.id, { rating }))).exitCode).toBe(2)
    })

    it("shows the handler's error for a blank name, and needs something to change", async () => {
        const company = await makeCompany({ name: 'Acme', url: null })
        expect((await failure(() => editCompany(app, company.id, { name: '' }))).message).toBe(
            'name is required',
        )
        expect((await failure(() => editCompany(app, company.id, {}))).exitCode).toBe(2)
        expect((await app.call('company:get', company.id))?.name).toBe('Acme')
    })

    it('saves notes from a file, trimmed', async () => {
        const company = await makeCompany({ url: null })
        const file = path.join(await mkdtemp(path.join(testDir(), 'notes-')), 'notes.md')
        await writeFile(file, '\n# Culture\n\nRemote first.\n\n')
        await editCompany(app, company.id, { notes: file })
        expect((await app.call('company:get', company.id))?.description).toBe(
            '# Culture\n\nRemote first.',
        )
    })

    it('looks the logo and profile up after a new website', async () => {
        const company = await makeCompany({ url: null })
        const { text } = await editCompany(app, company.id, { website: 'https://acme.com' })
        expect(text).toContain('Looked up its logo and profile.')
        expect(lookUpSiteIcon).toHaveBeenCalledWith('https://acme.com')
        expect((await app.call('company:get', company.id))?.profile?.url).toBe('https://acme.com')
    })
})

describe('deleting a company', () => {
    it('needs --yes when it has applications, and deletes nothing without it', async () => {
        const company = await makeCompany()
        await applicationAt(company.id)
        const err = await failure(() => deleteCompany(app, company.id, {}))
        expect([err.exitCode, err.message]).toEqual([
            2,
            'This also deletes Acme Corp from 1 application. Run again with --yes to delete.',
        ])
        expect(await app.call('company:get', company.id)).not.toBeNull()
    })

    it('leaves applications without it, and the undo brings back it, its locations and links', async () => {
        const company = await makeCompany()
        const tracker = await applicationAt(company.id)
        const location = await makeCompanyLocation({ companyId: company.id })

        const output = await deleteCompany(app, company.id, { yes: true })
        expect(await listingCompany(tracker.id)).toBeNull()
        expect(await app.call('companyLocation:get', location.id)).toBeNull()

        await runRestore(restoreOf(output))
        expect(await app.call('company:get', company.id)).not.toBeNull()
        expect(await app.call('companyLocation:get', location.id)).not.toBeNull()
        expect(await listingCompany(tracker.id)).toBe(company.id)
    })

    it('moves applications with --move-to, and the undo moves them back', async () => {
        const company = await makeCompany({ name: 'Old Co', url: null })
        const target = await makeCompany({ name: 'New Co', url: null })
        const tracker = await applicationAt(company.id)

        const output = await deleteCompany(app, company.id, { 'move-to': 'New Co', yes: true })
        expect(output.text).toContain('Moved 1 application (1 open) to New Co.')
        expect(await listingCompany(tracker.id)).toBe(target.id)

        await runRestore(restoreOf(output))
        expect(await listingCompany(tracker.id)).toBe(company.id)
    })

    it("clears a moved application's office, and the printed undo puts it back", async () => {
        const company = await makeCompany({ name: 'Old Co', url: null })
        await makeCompany({ name: 'New Co', url: null })
        const office = await makeCompanyLocation({ companyId: company.id })
        const search = await makeJobSearch({ name: 'Spring' })
        const listing = await makeJobListing({
            companyId: company.id,
            workplaceType: 'onsite',
            companyLocationId: office.id,
        })
        const tracker = await makeApplicationTracker({
            jobSearchId: search.id,
            jobListingId: listing.id,
        })
        const officeOf = async () =>
            (await app.call('applicationTracker:get', tracker.id))?.jobListing.companyLocationId

        const output = await deleteCompany(app, company.id, { 'move-to': 'New Co', yes: true })
        expect(await officeOf()).toBeNull()

        await runRestore(restoreOf(output))
        expect(await officeOf()).toBe(office.id)
    })

    it('deletes a company with no applications without --yes, and restores it', async () => {
        const company = await makeCompany({ url: null })
        const output = await deleteCompany(app, company.id, {})
        expect(output.text).toContain(`Undo with: two-weeks restore company ${company.id}`)
        expect(await app.call('company:get', company.id)).toBeNull()
        await runRestore(restoreOf(output))
        expect(await app.call('company:get', company.id)).not.toBeNull()
    })
})

describe('logos and profiles', () => {
    it('clears the logo so lookups leave it removed', async () => {
        const company = await makeCompany({ logoFileName: 'x.png', logoSource: 'site' })
        const output = await clearLogo(app, company.id)
        expect(output.text).toBe(`Removed the logo of ${shortId(company.id)}  ${company.name}`)
        const cleared = await app.call('company:get', company.id)
        expect([cleared?.logoFileName, cleared?.logoSource]).toEqual([null, 'user'])
    })

    it('says why a lookup found nothing', async () => {
        const without = await makeCompany({ name: 'No Site', url: null })
        expect((await findLogo(app, without.id)).text).toContain(
            'Add a website to look a logo up automatically.',
        )
        const withSite = await makeCompany({ name: 'Acme' })
        expect((await findLogo(app, withSite.id)).text).toBe(
            `${shortId(withSite.id)}  Acme: No logo found on that site.`,
        )
    })

    it('prints the company and its looked-up profile after a refresh', async () => {
        const company = await makeCompany({ name: 'Acme', url: 'https://acme.com' })
        expect((await refreshProfile(app, company.id)).text).toBe(
            `${shortId(company.id)}  Acme\n  Updated ${day(new Date())}`,
        )
    })

    it("shows the app's error refreshing a profile without a website", async () => {
        const company = await makeCompany({ url: null })
        expect((await failure(() => refreshProfile(app, company.id))).message).toBe(
            'Add a website to look the company up',
        )
    })
})

describe('locations', () => {
    it("shows the handler's errors and refuses a figure that isn't a whole number", async () => {
        const company = await makeCompany()
        expect((await failure(() => addLocation(app, company.id, {}))).message).toBe(
            'address is required',
        )
        const far = await failure(() =>
            addLocation(app, company.id, { address: 'X', commute: '700' }),
        )
        expect(far.exitCode).toBe(1)
        const typo = await failure(() =>
            addLocation(app, company.id, { address: 'X', commute: 'x' }),
        )
        expect(typo.exitCode).toBe(2)
        expect(await app.call('companyLocation:getAll')).toEqual([])
    })

    it('adds a location and names it by label, else address, with the company', async () => {
        const company = await makeCompany({ name: 'Acme' })
        const labeled = await addLocation(app, company.id, { address: '1 Main St', name: 'HQ' })
        const labeledId = (labeled.data as { id: string }).id
        expect(labeled.text).toBe(`Added ${shortId(labeledId)}  HQ  at Acme`)
        const bare = await addLocation(app, company.id, { address: '2 Side St' })
        const bareId = (bare.data as { id: string }).id
        expect(bare.text).toBe(`Added ${shortId(bareId)}  2 Side St  at Acme`)
    })

    it('clears one figure and leaves the rest', async () => {
        const company = await makeCompany()
        const location = await makeCompanyLocation({
            companyId: company.id,
            label: 'HQ',
            commuteMinutes: 30,
            commuteMiles: 12,
        })
        const output = await editLocation(app, company.id, location.id, { commute: '' })
        expect(output.text).toBe(`Updated ${shortId(location.id)}  HQ`)
        expect(await app.call('companyLocation:get', location.id)).toMatchObject({
            label: 'HQ',
            address: location.address,
            commuteMinutes: null,
            commuteMiles: 12,
        })
    })

    it("doesn't find another company's location", async () => {
        const company = await makeCompany()
        const other = await makeCompanyLocation()
        const err = await failure(() => editLocation(app, company.id, other.id, { name: 'X' }))
        expect(err.message).toBe(`No location with id ${other.id}`)
    })

    it('deletes a location and the undo brings it back', async () => {
        const company = await makeCompany()
        const location = await makeCompanyLocation({ companyId: company.id })
        const output = await deleteLocation(app, company.id, location.id)
        expect(output.text).toContain(`Undo with: two-weeks restore location ${location.id}`)
        expect(await app.call('companyLocation:get', location.id)).toBeNull()
        await runRestore(restoreOf(output))
        expect(await app.call('companyLocation:get', location.id)).not.toBeNull()
    })
})
