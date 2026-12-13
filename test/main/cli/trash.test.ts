// `trash list` over a real socket and database: every row it prints restores as printed (sc-455).
import { mkdtemp } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KIND_OF_TABLE, RESTORE_KINDS, restore } from '../../../src/cli/commands/restore'
import { listTrash } from '../../../src/cli/commands/trash'
import { CliError, connect, type Connection } from '../../../src/cli/connection'
import type { Values } from '../../../src/cli/spec'
import { TRASH_ENTITIES } from '../../../src/models'
import { compareStatuses } from '../../../src/shared/applicationStatus'
import { jobListingUpdateOf } from '../../../src/shared/jobListing'
import { firstKeys } from '../../../src/shared/orderKey'
import { startRpcServer, type RpcServer } from '../../../src/rpc/server'
import { setupTestDb, testDir } from '../helpers/db'
import {
    makeApplicationTracker,
    makeApplicationTrackerStatus,
    makeCompany,
    makeCompensation,
    makeJobListing,
    makeJobSearch,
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

type Row = { kind: string; id: string; label: string; deletedAt: Date; restore: string[] }

const list = async (values: Values = {}) => (await listTrash(app, values)).data as Row[]

/** Runs a printed `restore ...` argv as the CLI would parse it. */
async function runRestore(argv: string[]) {
    const [, kind, id, ...rest] = argv
    const values: Values = {}
    for (let i = 0; i < rest.length; i += 2) values[rest[i]!.replace(/^--/, '')] = rest[i + 1]
    return restore(app, kind!, id!, values)
}

describe('trash list', () => {
    it('names every kind restore takes by the table the app lists, and no other', () => {
        expect(new Set(Object.keys(KIND_OF_TABLE))).toEqual(new Set(TRASH_ENTITIES))
        expect(new Set(Object.values(KIND_OF_TABLE))).toEqual(new Set(Object.keys(RESTORE_KINDS)))
    })

    it('prints a restore for each row that brings it back as it was', async () => {
        const tracker = await makeApplicationTracker()
        const keys = firstKeys(3)
        const steps = []
        for (const [i, status] of ['A', 'B', 'C'].entries())
            steps.push(
                await makeApplicationTrackerStatus({
                    applicationTrackerId: tracker.id,
                    status,
                    position: keys[i],
                    eventDate: null,
                }),
            )
        await app.call('applicationTrackerStatus:delete', steps[1]!.id)

        const pay = await makeCompensation()
        const listing = await makeJobListing({ compensationId: pay.id })
        await makeApplicationTracker({ jobListingId: listing.id })
        const held = (await app.call('jobListing:get', listing.id))!
        await app.call('jobListing:saveWithPay', jobListingUpdateOf(held), null)

        const [from, to] = [await makeCompany(), await makeCompany({ name: 'Other' })]
        const moved = await makeJobListing({ companyId: from.id })
        await app.call('company:delete', from.id, to.id)

        const search = await makeJobSearch()
        await app.call('jobSearch:delete', search.id)

        const rows = await list()
        expect(rows.map((r) => r.kind).sort()).toEqual(['company', 'pay', 'search', 'step'])
        for (const row of rows) await runRestore(row.restore)

        expect(await list()).toEqual([])
        const order = (await app.call('applicationTracker:get', tracker.id))!.statuses
        expect([...order].sort(compareStatuses).map((s) => s.status)).toEqual(['A', 'B', 'C'])
        expect((await app.call('jobListing:get', listing.id))!.compensation?.id).toBe(pay.id)
        expect((await app.call('jobListing:get', moved.id))!.company?.id).toBe(from.id)
        expect(await app.call('jobSearch:get', search.id)).not.toBeNull()
    })

    it('shows each row with its restore command, and filters by --kind and --since', async () => {
        const company = await makeCompany({ name: 'Acme', objectDeleted: '2026-01-01T12:00:00Z' })
        await makeJobSearch({ name: 'Spring', objectDeleted: '2026-03-01T12:00:00Z' })
        const out = await listTrash(app, { kind: 'company' })
        expect(out.text).toMatch(
            new RegExp(
                `^2026-01-0\\d \\d\\d:\\d\\d  company  Acme\n  two-weeks restore company ${company.id}$`,
            ),
        )
        expect((await list({ since: '2026-02-01' })).map((r) => r.label)).toEqual(['Spring'])
        expect((await listTrash(app, { since: '2027-01-01' })).text).toBe(
            'Nothing deleted to restore.',
        )
    })

    it('refuses a kind restore does not take', async () => {
        const err = await listTrash(app, { kind: 'widget' }).catch((e: unknown) => e)
        expect(err).toBeInstanceOf(CliError)
        expect((err as CliError).message).toMatch(/^--kind must be one of: application, step/)
    })
})
