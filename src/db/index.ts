import { AsyncLocalStorage } from 'node:async_hooks'
import { drizzle } from 'drizzle-orm/libsql'
import { migrate } from 'drizzle-orm/libsql/migrator'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import type { Client } from '@libsql/client'
import { relations } from './relations'
import { announceChanges, drainChanges, installChangeLog } from './changes'
import type { DataChanges } from '../shared/dataChanges'

function connect(url: string) {
    return drizzle({ connection: { url }, relations })
}

// Inferred, not `LibSQLDatabase<typeof relations>`, which drops the `$client` tests need to close the file.
export type Db = ReturnType<typeof connect>

let _db: Db | null = null

// Typed out rather than linted so a write through an alias (`const db = getDb()`) or a CTE (`with`) can't skip writeTransaction.
export type ReadDb = Omit<
    Db,
    'insert' | 'update' | 'delete' | 'run' | 'transaction' | 'batch' | 'with'
>

/**
 * `url` is a libsql connection string, not a path (`file:/abs/path.db`). The
 * caller resolves it, so this module has no opinion about where the app keeps
 * its data and no dependency on electron — which is also what lets a test drive
 * the handlers in plain node. See main/app/paths.ts for the packaged-vs-dev paths.
 */
export function initDb(url: string) {
    _db = connect(url)
    return _db
}

export async function runMigrations(migrationsFolder: string) {
    // One fsync per commit instead of several. Saved in the file, so every pooled connection gets it.
    await fullDb().$client.execute('PRAGMA journal_mode = WAL')
    await migrate(fullDb(), { migrationsFolder })
    await installChangeLog(fullDb().$client)
}

/** Migrates a database file the app doesn't have open. */
export async function migrateFile(file: string, migrationsFolder: string) {
    const db = connect(`file:${file}`)
    try {
        await migrate(db, { migrationsFolder })
    } finally {
        db.$client.close()
    }
}

/** The names of the migrations a database has had; empty for a new one. */
export async function appliedMigrations(client: Pick<Client, 'execute'> = fullDb().$client) {
    const { rows: tables } = await client.execute(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'",
    )
    if (!tables.length) return []
    const { rows } = await client.execute('SELECT name FROM __drizzle_migrations')
    return rows.map((row) => row.name as string)
}

/** The names of the migrations this version of the app has. */
export const knownMigrations = (migrationsFolder: string) =>
    readMigrationFiles({ migrationsFolder }).map((migration) => migration.name)

function fullDb(): Db {
    if (!_db) throw new Error('db not initialized — call initDb(url) first')
    return _db
}

/** Reads only. Every write goes through `writeTransaction`. */
export function getDb(): ReadDb {
    return fullDb()
}

export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

let writeQueue: Promise<unknown> = Promise.resolve()
const inWrite = new AsyncLocalStorage<true>()

/**
 * Runs `fn` in a transaction once every earlier one has settled. libsql gives
 * each transaction its own connection, and the local driver is synchronous, so
 * a write that lands while another transaction is open can't wait for it: it
 * fails with SQLITE_BUSY. That includes a plain statement, so single writes
 * come through here too.
 *
 * Nesting would wait on itself forever, so it throws instead. Pass `tx` down.
 * After the commit it announces what the write changed (db/changes.ts).
 */
export function writeTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    if (inWrite.getStore()) {
        return Promise.reject(new Error('writeTransaction inside another — pass its tx instead'))
    }
    const run = writeQueue.then(async () => {
        let changes: DataChanges = {}
        const result = await inWrite.run(true, () =>
            fullDb().transaction(async (tx) => {
                const value = await fn(tx)
                changes = await drainChanges(tx)
                return value
            }),
        )
        // Outside inWrite, so a listener may write.
        announceChanges(changes)
        return result
    })
    writeQueue = run.catch(() => undefined)
    return run
}

/** On the write queue but outside a transaction, which VACUUM can't run in. */
function onWriteQueue(run: () => Promise<void>): Promise<void> {
    if (inWrite.getStore()) return Promise.reject(new Error('vacuum inside a writeTransaction'))
    const done = writeQueue.then(run)
    writeQueue = done.catch(() => undefined)
    return done
}

export function vacuum(): Promise<void> {
    return onWriteQueue(async () => {
        const client = getDb().$client
        await client.execute('VACUUM')
        // In WAL mode VACUUM writes every page through the WAL; truncate it so the file isn't held twice.
        const { rows } = await client.execute('PRAGMA wal_checkpoint(TRUNCATE)')
        if (rows[0]?.busy) console.warn('[db] WAL checkpoint after VACUUM was busy')
    })
}

let releaseHeld: (() => void) | null = null

/**
 * Copies the open database, WAL included, to a new `file`. With `holdWrites`, every later write waits
 * for releaseWrites(), so none is reported saved that the copy lacks.
 */
export function snapshotInto(file: string, { holdWrites = false } = {}): Promise<void> {
    const copied = onWriteQueue(async () => {
        await getDb().$client.execute({ sql: 'VACUUM INTO ?', args: [file] })
    })
    if (holdWrites)
        writeQueue = copied.then(
            () => new Promise<void>((resolve) => (releaseHeld = resolve)),
            () => undefined,
        )
    return copied
}

export function releaseWrites() {
    releaseHeld?.()
    releaseHeld = null
}

/** Checkpoints before closing: libsql closes lazily, so a process exiting right after would leave the WAL. */
export async function closeDb() {
    if (!_db) return
    const db = _db
    releaseWrites()
    await writeQueue
    _db = null
    try {
        // A busy checkpoint reports it in its row rather than throwing.
        const { rows } = await db.$client.execute('PRAGMA wal_checkpoint(TRUNCATE)')
        if (rows[0]?.busy) console.warn('[db] WAL checkpoint was busy; it replays on next open')
    } finally {
        db.$client.close()
    }
}
