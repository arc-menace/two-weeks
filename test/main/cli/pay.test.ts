// Pay commands over a real socket and database: what the flags write into a
// listing's or step's package, the form's checks, offer and counter, and
// removals that the printed restore links back.
import { mkdtemp, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { isNull } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setListingPay, setStepPay } from '../../../src/cli/commands/pay'
import { restore } from '../../../src/cli/commands/restore'
import { CliError, connect, type Connection } from '../../../src/cli/connection'
import type { Values } from '../../../src/cli/spec'
import { getDb } from '../../../src/db'
import * as schema from '../../../src/db/schema'
import type {
    ApplicationTracker,
    ApplicationTrackerStatus,
    NewApplicationTrackerStatus,
} from '../../../src/models'
import { blankCompensationItem } from '../../../src/shared/compensation'
import { startRpcServer, type RpcServer } from '../../../src/rpc/server'
import { setupTestDb, testDir } from '../helpers/db'
import {
    makeApplicationTracker,
    makeJobListing,
    makeJobSearch,
    makeUser,
} from '../helpers/factories'

setupTestDb()

let server: RpcServer
let app: Connection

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

/** Runs a printed `restore ...` argv as the CLI would parse it. */
async function runRestore(argv: string[]) {
    const [, kind, id, ...rest] = argv
    const values: Values = {}
    for (let i = 0; i < rest.length; i += 2) values[rest[i]!.replace(/^--/, '')] = rest[i + 1]
    return restore(app, kind!, id!, values)
}

const livePackages = () =>
    getDb()
        .select({ id: schema.compensationTable.id })
        .from(schema.compensationTable)
        .where(isNull(schema.compensationTable.objectDeleted))

let tracker: { id: string }

beforeEach(async () => {
    const search = await makeJobSearch()
    await makeUser({ activeJobSearchId: search.id })
    const listing = await makeJobListing({ jobTitle: 'Engineer' })
    tracker = await makeApplicationTracker({ jobSearchId: search.id, jobListingId: listing.id })
})

const read = async () =>
    (await app.call('applicationTracker:get', tracker.id)) as ApplicationTracker
const listed = async () => (await read()).jobListing.compensation
const stepPay = async (id: string) =>
    (await app.call('applicationTrackerStatus:get', id)) as ApplicationTrackerStatus

async function makeStep(fields: Partial<NewApplicationTrackerStatus> = {}) {
    const id = await app.call('applicationTrackerStatus:create', {
        applicationTrackerId: tracker.id,
        status: 'Offer',
        title: null,
        eventDate: new Date(2026, 10, 3),
        eventHasTime: false,
        durationMinutes: null,
        location: null,
        contactMethod: null,
        completed: null,
        icon: null,
        color: null,
        kind: 'offer',
        compensationId: null,
        ...fields,
    })
    return (await app.call('applicationTrackerStatus:get', id)) as ApplicationTrackerStatus
}

describe("a listing's stated pay", () => {
    it('creates and links a package from the flags, in hundredths', async () => {
        const out = await setListingPay(app, tracker.id, { base: '120k-150k', currency: 'usd' })
        const pay = await listed()
        expect(pay).toMatchObject({ currency: 'USD' })
        expect(pay!.items).toHaveLength(1)
        expect(pay!.items[0]).toMatchObject({
            kind: 'base',
            amountMin: 12_000_000,
            amountMax: 15_000_000,
            period: 'year',
        })
        expect(out.text).toBe(
            `Pay set on ${tracker.id.slice(0, 8)}  Engineer — no company: $120K–$150K/yr`,
        )
    })

    it('keeps the base item and adds a percent bonus on a second run', async () => {
        await setListingPay(app, tracker.id, { base: '100k' })
        const base = (await listed())!.items[0]!
        await setListingPay(app, tracker.id, { bonus: '10%' })
        const items = (await listed())!.items
        expect(items.map((i) => i.kind)).toEqual(['base', 'bonus'])
        expect(items[0]!.id).toBe(base.id)
        expect(items[1]).toMatchObject({ percentMin: 1000, amountMin: null, isGuaranteed: false })
    })

    it("prints the form's message for a figure it can't read, and writes nothing", async () => {
        const err = await failure(() => setListingPay(app, tracker.id, { base: 'abc' }))
        expect(err.message).toBe("Base pay: 'abc' isn't a number.")
        expect(await listed()).toBeNull()
        expect(await livePackages()).toEqual([])
    })

    it('needs a base for --period', async () => {
        const err = await failure(() => setListingPay(app, tracker.id, { period: 'month' }))
        expect(err.exitCode).toBe(2)
        expect(err.message).toBe("--period is the base pay's; give --base too")
    })

    it('says what to give when nothing is', async () => {
        const err = await failure(() => setListingPay(app, tracker.id, {}))
        expect(err.exitCode).toBe(2)
        expect(err.message).toBe(
            'Nothing to change. Give --base, --bonus, --sign-on, --equity, --period, --currency, --hours, --notes, --yearly, --package or --clear.',
        )
    })

    it('sends a --package file whole', async () => {
        const file = path.join(testDir(), `pay-${Date.now()}.json`)
        await writeFile(
            file,
            JSON.stringify({
                currency: 'EUR',
                hoursPerWeek: 35,
                notes: 'From the recruiter',
                annualOverrideMin: null,
                annualOverrideMax: null,
                items: [
                    blankCompensationItem('pay', 'base', {
                        amountMin: 9_000_000,
                        amountMax: 9_000_000,
                        period: 'year',
                    }),
                ],
            }),
        )
        await setListingPay(app, tracker.id, { package: file })
        expect(await listed()).toMatchObject({
            currency: 'EUR',
            hoursPerWeek: 35,
            notes: 'From the recruiter',
            items: [expect.objectContaining({ amountMin: 9_000_000 })],
        })
    })

    it('refuses --package beside other pay flags', async () => {
        const err = await failure(() =>
            setListingPay(app, tracker.id, { package: 'pay.json', base: '1' }),
        )
        expect(err.exitCode).toBe(2)
        expect(err.message).toBe('--package is the whole package; leave out the other pay flags')
    })

    it('removes it with --clear and the printed restore links it back', async () => {
        await setListingPay(app, tracker.id, { base: '100k' })
        const saved = (await listed())!
        const out = await setListingPay(app, tracker.id, { clear: true })
        const listingId = (await read()).jobListing.id
        expect(out.text).toBe(
            `Removed the pay on ${tracker.id.slice(0, 8)}  Engineer — no company\n` +
                `Undo with: two-weeks restore pay ${saved.id} --listing ${listingId}`,
        )
        expect(await listed()).toBeNull()
        expect(await livePackages()).toEqual([])

        await runRestore((out.data as { restore: string[] }).restore)
        expect((await listed())?.id).toBe(saved.id)
        expect((await listed())!.items[0]!.amountMin).toBe(10_000_000)
    })

    it('refuses a restore onto a listing that has other pay now, leaving that pay linked', async () => {
        await setListingPay(app, tracker.id, { base: '100k' })
        const out = await setListingPay(app, tracker.id, { clear: true })
        await setListingPay(app, tracker.id, { base: '200k' })
        const newer = (await listed())!

        const err = await failure(() => runRestore((out.data as { restore: string[] }).restore))
        expect(err.message).toBe(
            `That listing has other pay now (${newer.id.slice(0, 8)}). Remove it first to restore this one.`,
        )
        expect((await listed())?.id).toBe(newer.id)
        expect((await livePackages()).map((p) => p.id)).toEqual([newer.id])
    })

    it('says there is nothing to remove', async () => {
        const err = await failure(() => setListingPay(app, tracker.id, { clear: true }))
        expect(err.message).toBe(
            `There is no pay to remove on ${tracker.id.slice(0, 8)}  Engineer — no company`,
        )
    })
})

describe("a step's offer or counter", () => {
    it('starts new pay from a copy of the listing', async () => {
        await setListingPay(app, tracker.id, { base: '100k' })
        const step = await makeStep()
        const out = await setStepPay(app, step.id, { bonus: '10%' })
        const pay = (await stepPay(step.id)).compensation!
        expect(pay.id).not.toBe((await listed())!.id)
        expect(pay.items.map((i) => i.kind)).toEqual(['base', 'bonus'])
        expect(out.text.split('\n')[1]).toBe('Started from the listing.')
        expect((await stepPay(step.id)).compensationFromCompany).toBe(true)
    })

    it("starts a counter from the offer before it, as the user's ask", async () => {
        const offer = await makeStep()
        await setStepPay(app, offer.id, { base: '100k' })
        const counter = await makeStep({
            status: 'Countered',
            kind: 'counter',
            eventDate: new Date(2026, 10, 4),
        })
        const out = await setStepPay(app, counter.id, { base: '120k' })
        const written = await stepPay(counter.id)
        expect(written.compensationFromCompany).toBe(false)
        expect(written.compensation!.items[0]!.amountMin).toBe(12_000_000)
        expect(out.text.split('\n')[0]).toMatch(/^Counter set on /)
        expect(out.text.split('\n')[1]).toBe('Started from “Offer”.')
    })

    it('takes --not-counter over the counter default', async () => {
        const step = await makeStep({ status: 'Countered', kind: 'counter' })
        await setStepPay(app, step.id, { base: '120k', 'not-counter': true })
        expect((await stepPay(step.id)).compensationFromCompany).toBe(true)
    })

    it('flips only the counter flag on existing pay', async () => {
        const step = await makeStep()
        await setStepPay(app, step.id, { base: '100k' })
        const before = (await stepPay(step.id)).compensation!
        await setStepPay(app, step.id, { counter: true })
        const after = await stepPay(step.id)
        expect(after.compensationFromCompany).toBe(false)
        expect(after.compensation!.id).toBe(before.id)
        expect(after.compensation!.items[0]!.amountMin).toBe(10_000_000)
    })

    it("refuses pay on a step that can't carry it, leaving no package behind", async () => {
        const step = await makeStep({ status: 'Interview', kind: 'interview' })
        const err = await failure(() => setStepPay(app, step.id, { base: '100k' }))
        expect(err.message).toBe(
            'Only a step that counts as Offer, Counteroffer or Accepted can carry pay. Remove its pay first.',
        )
        expect(await livePackages()).toEqual([])
    })

    it('removes it with --clear and the printed restore links it back', async () => {
        const step = await makeStep()
        await setStepPay(app, step.id, { base: '100k', counter: true })
        const saved = (await stepPay(step.id)).compensation!
        const out = await setStepPay(app, step.id, { clear: true })
        expect(out.text.split('\n')[1]).toBe(
            `Undo with: two-weeks restore pay ${saved.id} --step ${step.id}`,
        )
        expect((await stepPay(step.id)).compensation).toBeNull()

        await runRestore((out.data as { restore: string[] }).restore)
        const back = await stepPay(step.id)
        expect(back.compensation?.id).toBe(saved.id)
        expect(back.compensationFromCompany).toBe(false)
    })

    it('deletes the package again when the restore cannot link it', async () => {
        const step = await makeStep()
        await setStepPay(app, step.id, { base: '100k' })
        const saved = (await stepPay(step.id)).compensation!
        await setStepPay(app, step.id, { clear: true })
        const interview = await makeStep({ status: 'Interview', kind: 'interview' })
        await expect(
            runRestore(['restore', 'pay', saved.id, '--step', interview.id]),
        ).rejects.toThrow('can carry pay')
        expect(await app.call('compensation:get', saved.id)).toBeNull()
    })

    it('says there is no pay to save with nothing to copy and no figures', async () => {
        const step = await makeStep()
        const err = await failure(() => setStepPay(app, step.id, { counter: true }))
        expect(err.exitCode).toBe(2)
        expect(err.message).toBe(
            'There is no pay to save. Give --base, --bonus, --sign-on, --equity, --period, --currency, --hours, --notes, --yearly, --package or --clear.',
        )
    })
})
