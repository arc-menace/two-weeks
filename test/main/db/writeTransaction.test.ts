// Overlapping writes in main. Without the queue in writeTransaction, a write
// that lands while another transaction is open fails with SQLITE_BUSY.
import { existsSync, statSync } from 'node:fs'
import { createClient } from '@libsql/client'
import { describe, expect, it } from 'vitest'
import { closeDb, initDb, writeTransaction } from '../../../src/db'
import * as schema from '../../../src/db/schema'
import {
    GetAllApplicationStatusOptions,
    ResetApplicationStatusOptions,
} from '../../../src/main/handlers/applicationStatusOptionHandler'
import {
    GetApplicationTracker,
    SetApplicationTrackerFavorite,
} from '../../../src/main/handlers/applicationTrackerHandler'
import { CreateJobSearch, GetAllJobSearches } from '../../../src/main/handlers/jobSearchHandler'
import { createSingletonRows, GetUser, UpdateUser } from '../../../src/main/handlers/userHandler'
import { AppError } from '../../../src/main/handlers/shared'
import { DEFAULT_STATUS_OPTIONS } from '../../../src/shared/applicationStatus'
import { setupTestDb, testDbFile } from '../helpers/db'
import { makeApplicationTracker } from '../helpers/factories'

setupTestDb()

describe('writeTransaction', () => {
    it('runs overlapping writes from different handlers', async () => {
        const tracker = await makeApplicationTracker()

        await Promise.all([
            createSingletonRows(),
            ResetApplicationStatusOptions(),
            SetApplicationTrackerFavorite(tracker.id, true),
        ])

        expect((await GetUser()).id).toBe(schema.USER_ID)
        expect(await GetAllApplicationStatusOptions()).toHaveLength(DEFAULT_STATUS_OPTIONS.length)
        expect((await GetApplicationTracker(tracker.id))?.favorite).toBe(true)
    })

    it('holds a single statement until the open transaction commits', async () => {
        let release!: () => void
        const gate = new Promise<void>((resolve) => (release = resolve))
        const open = writeTransaction(async (tx) => {
            await tx.insert(schema.jobSearchTable).values({ name: 'Held open' })
            await gate
        })

        const plain = CreateJobSearch({
            name: 'Single statement',
            icon: null,
            startDate: new Date(2026, 8, 1),
            endDate: null,
        })
        release()

        await Promise.all([open, plain])
        expect((await GetAllJobSearches()).map((s) => s.name).sort()).toEqual([
            'Held open',
            'Single statement',
        ])
    })

    it('does not let a write that throws hold up the next', async () => {
        const ghost = { id: schema.USER_ID } as Parameters<typeof UpdateUser>[0]

        const [failed, created] = await Promise.allSettled([
            UpdateUser(ghost),
            createSingletonRows(),
        ])

        expect(failed.status).toBe('rejected')
        expect((failed as PromiseRejectedResult).reason).toBeInstanceOf(AppError)
        expect(created.status).toBe('fulfilled')
    })

    it('rejects a nested call instead of waiting on itself', async () => {
        await expect(
            writeTransaction(() => writeTransaction(() => Promise.resolve())),
        ).rejects.toThrow('inside another')
        await expect(createSingletonRows()).resolves.toBeUndefined()
    })
})

describe('the database file', () => {
    it('is in WAL mode for a connection opened later', async () => {
        const other = createClient({ url: `file:${testDbFile()}` })
        try {
            const { rows } = await other.execute('PRAGMA journal_mode')
            expect(rows[0]?.journal_mode).toBe('wal')
        } finally {
            other.close()
        }
    })

    it('lets a write still open when closeDb is called commit, and leaves no WAL', async () => {
        let release!: () => void
        const gate = new Promise<void>((resolve) => (release = resolve))
        const open = writeTransaction(async (tx) => {
            await tx.insert(schema.jobSearchTable).values({ name: 'Open at quit' })
            await gate
        })
        try {
            const closing = closeDb()
            release()
            await Promise.all([open, closing])

            const wal = `${testDbFile()}-wal`
            expect(existsSync(wal) ? statSync(wal).size : 0).toBe(0)
        } finally {
            // The rest of the file, and destroyTestDb, need an open db.
            initDb(`file:${testDbFile()}`)
        }
        expect((await GetAllJobSearches()).map((s) => s.name)).toEqual(['Open at quit'])
    })
})
