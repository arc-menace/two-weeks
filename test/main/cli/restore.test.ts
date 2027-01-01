// `restore`'s generic paths over a real socket and database.
import { mkdtemp } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { restore } from '../../../src/cli/commands/restore'
import { deleteStatus } from '../../../src/cli/commands/settings'
import { CliError, connect, type Connection } from '../../../src/cli/connection'
import { onDataChanges } from '../../../src/db/changes'
import { startRpcServer, type RpcServer } from '../../../src/rpc/server'
import type { DataChanges } from '../../../src/shared/dataChanges'
import { setupTestDb, testDir } from '../helpers/db'
import {
    makeApplicationStatusOption,
    makeApplicationTracker,
    makeApplicationTrackerStatus,
    makeCompany,
    makeCompanyLocation,
    makeJobListing,
    makeJobSearch,
} from '../helpers/factories'
import { compareStatuses } from '../../../src/shared/applicationStatus'
import { firstKeys } from '../../../src/shared/orderKey'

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

describe('restore', () => {
    it('refuses a kind it does not know, listing the kinds', async () => {
        const err = await failure(() => restore(app, 'widget', 'abcd1234', {}))
        expect(err.exitCode).toBe(2)
        expect(err.message).toMatch(/^Can't restore "widget"\. Kinds: application, step, search/)
    })

    it("says so when the id isn't deleted", async () => {
        const search = await makeJobSearch({ name: 'Live' })
        const err = await failure(() => restore(app, 'search', search.id, {}))
        expect(err.message).toBe(`Nothing to restore: no deleted search with id ${search.id}`)
    })

    it('needs --listing or --step for pay, and not both', async () => {
        const message = 'Give --listing <id> or --step <id>, as the delete printed'
        expect((await failure(() => restore(app, 'pay', 'abcd1234', {}))).message).toBe(message)
        const both = { listing: 'a', step: 'b' }
        expect((await failure(() => restore(app, 'pay', 'abcd1234', both))).message).toBe(message)
    })

    it('refuses a --deletion that is not JSON', async () => {
        const company = await makeCompany()
        await app.call('company:delete', company.id)
        const err = await failure(() =>
            restore(app, 'company', company.id, { deletion: 'not json' }),
        )
        expect(err.exitCode).toBe(2)
        expect(err.message).toBe('--deletion must be the JSON the delete printed')
    })

    it('brings a company back without --deletion', async () => {
        const company = await makeCompany()
        await app.call('company:delete', company.id)
        const out = await restore(app, 'company', company.id, {})
        expect(out.text).toBe(`Restored company ${company.id.slice(0, 8)}`)
        expect(await app.call('company:get', company.id)).not.toBeNull()
    })

    it('tells the window to re-read the listings at a location it brings back (sc-832)', async () => {
        const office = await makeCompanyLocation()
        const listing = await makeJobListing({
            companyId: office.companyId,
            companyLocationId: office.id,
        })
        await app.call('companyLocation:delete', office.id)
        const pushed: DataChanges[] = []
        const stop = onDataChanges((c) => pushed.push(c))
        try {
            await restore(app, 'location', office.id, {})
        } finally {
            stop()
        }
        expect(pushed).toEqual([{ companyLocation: [office.id], jobListing: [listing.id] }])
    })

    it('puts a step back after --after, and first without it', async () => {
        const tracker = await makeApplicationTracker()
        const steps = []
        const keys = firstKeys(3)
        for (const [i, status] of ['A', 'B', 'C'].entries())
            steps.push(
                await makeApplicationTrackerStatus({
                    applicationTrackerId: tracker.id,
                    status,
                    position: keys[i],
                    eventDate: null,
                }),
            )
        const [a, , c] = steps
        const order = async () =>
            [...(await app.call('applicationTracker:get', tracker.id))!.statuses]
                .sort(compareStatuses)
                .map((s) => s.status)

        await app.call('applicationTrackerStatus:delete', a!.id)
        await restore(app, 'step', a!.id, { after: c!.id })
        expect(await order()).toEqual(['B', 'C', 'A'])

        await app.call('applicationTrackerStatus:delete', a!.id)
        await restore(app, 'step', a!.id, {})
        expect(await order()).toEqual(['A', 'B', 'C'])
    })

    it('lists both when a name given to delete is two statuses (sc-803)', async () => {
        const [a, b] = [
            await makeApplicationStatusOption({ status: 'Applied' }),
            await makeApplicationStatusOption({ status: 'applied' }),
        ]
        await expect(deleteStatus(app, 'Applied')).rejects.toThrow(
            `Applied matches more than one status:\n  ${a.id}  Applied\n  ${b.id}  applied`,
        )
        await deleteStatus(app, b.id.slice(0, 8))
        expect((await deleteStatus(app, 'Applied')).text).toContain('Deleted')
    })

    it('points out a status with the same name, as a reset leaves (sc-803)', async () => {
        const old = await makeApplicationStatusOption({ status: 'Applied' })
        await app.call('applicationStatusOption:delete', old.id)
        expect((await restore(app, 'status', old.id, {})).text).toBe(
            `Restored status ${old.id.slice(0, 8)}`,
        )

        await app.call('applicationStatusOption:delete', old.id)
        const live = await makeApplicationStatusOption({ status: 'applied' })
        const again = await restore(app, 'status', old.id, {})
        expect(again.data).toMatchObject({ duplicateOf: live.id })
        expect(again.text).toBe(
            `Restored status ${old.id.slice(0, 8)}\nThere is another status named "applied". To remove it: two-weeks statuses delete ${live.id.slice(0, 8)}`,
        )
    })
})
