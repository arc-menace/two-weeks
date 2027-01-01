import { AsyncLocalStorage } from 'node:async_hooks'
import { drizzle } from 'drizzle-orm/libsql'
import { migrate } from 'drizzle-orm/libsql/migrator'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import { getTableConfig } from 'drizzle-orm/sqlite-core'
import type { Client } from '@libsql/client'
import { relations } from './relations'
import { ALL_TABLES, announceChanges, drainChanges, installChangeLog } from './changes'
import type { DataChanges } from '../shared/dataChanges'
import { releaseWrites, resetWriteHold, whenWritable } from './writeHold'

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
    resetWriteHold()
    _db = connect(url)
    return _db
}

export async function runMigrations(migrationsFolder: string) {
    // One fsync per commit instead of several. Saved in the file, so every pooled connection gets it.
    await fullDb().$client.execute('PRAGMA journal_mode = WAL')
    await migrate(fullDb(), { migrationsFolder })
    await installChangeLog(fullDb().$client)
}

/** Runs `use` on a database file the app doesn't have open. */
export async function withDbFile<T>(file: string, use: (db: Db) => Promise<T>): Promise<T> {
    const db = connect(`file:${file}`)
    try {
        return await use(db)
    } finally {
        db.$client.close()
    }
}

export const migrateFile = (file: string, migrationsFolder: string) =>
    withDbFile(file, (db) => migrate(db, { migrationsFolder }))

/** Drizzle's own table, read here and by the check before the database opens (migrationBackup.ts). */
export const HAS_MIGRATIONS_SQL =
    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'"
export const MIGRATION_NAMES_SQL = 'SELECT name FROM __drizzle_migrations'

/** The names of the migrations a database has had; empty for a new one. */
export async function appliedMigrations(client: Pick<Client, 'execute'> = fullDb().$client) {
    const { rows: tables } = await client.execute(HAS_MIGRATIONS_SQL)
    if (!tables.length) return []
    const { rows } = await client.execute(MIGRATION_NAMES_SQL)
    return rows.map((row) => row.name as string)
}

/** Whether a database has every table and column the app uses, which its list of migrations only claims. */
export async function hasWholeSchema(client: Pick<Client, 'execute'>) {
    const { rows } = await client.execute(
        `SELECT t.name AS "table", c.name AS "column" FROM sqlite_master t, pragma_table_info(t.name) c
        WHERE t.type = 'table'`,
    )
    const found = new Set(rows.map((row) => `${row.table as string}.${row.column as string}`))
    return ALL_TABLES.map(getTableConfig).every(({ name, columns }) =>
        columns.every((column) => found.has(`${name}.${column.name}`)),
    )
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
    return whenWritable(() => queueTransaction(fn))
}

function queueTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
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

/** Copies the open database, WAL included, to a new `file`. */
export function snapshotInto(file: string): Promise<void> {
    return onWriteQueue(async () => {
        await getDb().$client.execute({ sql: 'VACUUM INTO ?', args: [file] })
    })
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
