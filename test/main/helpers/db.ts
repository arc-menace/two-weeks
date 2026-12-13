// Temp-database harness for the main-process tests. Each test file gets its own
// SQLite file under this run's temp dir (see globalSetup.ts), built by running
// the real ./drizzle migrations, so a schema edit that was never generated
// fails here first.
import { mkdtemp, rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { is, sql } from 'drizzle-orm'
import { SQLiteTable } from 'drizzle-orm/sqlite-core'
import { afterAll, beforeAll, beforeEach, inject } from 'vitest'
import { getDb, initDb, runMigrations, type Db } from '../../../src/db'
import * as schema from '../../../src/db/schema'
import { initImageStore } from '../../../src/main/images/imageStore'
import { initTranscripts, transcriptsSettled } from '../../../src/main/ai/interviewTranscripts'
import { chatTranscriptsSettled, initChatTranscripts } from '../../../src/main/ai/chatTranscripts'
import { initAttachments } from '../../../src/main/documents/attachments'

export const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../../drizzle', import.meta.url))

/** Every table the schema exports, found rather than listed so it cannot go stale. */
export const ALL_TABLES: SQLiteTable[] = Object.values(schema).filter((value) =>
    is(value, SQLiteTable),
)

let tempDir: string | null = null

/** The current file's temp dir. Also holds the image store, interview transcripts and attached files. */
export function testDir() {
    if (!tempDir) throw new Error('test db not created — call setupTestDb() first')
    return tempDir
}

/** The current file's database. */
export function testDbFile() {
    return path.join(testDir(), 'test.db')
}

/** The full handle: tests arrange data with plain writes, which getDb()'s type leaves out for src. */
export function writableDb(): Db {
    return getDb() as Db
}

/** Fresh migrated database. Vitest isolates modules per file, so the `_db`
 *  singleton in src/db never leaks between files. */
export async function createTestDb() {
    tempDir = await mkdtemp(path.join(inject('testRunDir'), 'file-'))
    initDb(`file:${testDbFile()}`)
    // Throwaway file, so skip the fsync per commit. The pragma is per connection;
    // serialized writes usually reuse this one, and any other just keeps fsync on.
    await writableDb().run(sql`PRAGMA synchronous = OFF`)
    initImageStore(path.join(tempDir, 'images'))
    initTranscripts(path.join(tempDir, 'interviews'))
    initChatTranscripts(path.join(tempDir, 'chats'))
    initAttachments(path.join(tempDir, 'attachments'))
    await runMigrations(MIGRATIONS_FOLDER)
    return getDb()
}

/** Hard delete of every row, soft-deleted ones included. Foreign keys are off
 *  for the duration so the order of the tables does not matter. */
export async function resetTestDb() {
    await transcriptsSettled()
    await chatTranscriptsSettled()
    if (tempDir) await rm(path.join(tempDir, 'interviews'), { recursive: true, force: true })
    if (tempDir) await rm(path.join(tempDir, 'chats'), { recursive: true, force: true })
    if (tempDir) await rm(path.join(tempDir, 'attachments'), { recursive: true, force: true })
    const db = writableDb()
    await db.run(sql`PRAGMA foreign_keys = OFF`)
    try {
        for (const table of ALL_TABLES) await db.delete(table)
        // Rows logged by writes made outside writeTransaction (db/changes.ts).
        await db.run(sql`DELETE FROM change_log`)
    } finally {
        await db.run(sql`PRAGMA foreign_keys = ON`)
    }
}

/**
 * @libsql/client never finalizes its statements, and the file stays open until
 * GC does, so on Windows the rm often fails. globalSetup.ts clears what a run
 * leaves behind.
 */
export async function destroyTestDb() {
    if (!tempDir) return
    getDb().$client.close()
    await rm(tempDir, { recursive: true, force: true }).catch(() => undefined)
    tempDir = null
}

/**
 * One line per test file. Migrates once, empties the tables before each test.
 *
 *     setupTestDb()
 */
export function setupTestDb() {
    beforeAll(createTestDb)
    beforeEach(resetTestDb)
    afterAll(destroyTestDb)
}
