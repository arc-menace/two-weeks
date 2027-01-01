// Migrates the database, copying it to the backups folder first when that would change it (sc-141), and
// refuses one a newer version has migrated (sc-788).
import { existsSync } from 'node:fs'
import { readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import {
    appliedMigrations,
    HAS_MIGRATIONS_SQL,
    knownMigrations,
    MIGRATION_NAMES_SQL,
    runMigrations,
    snapshotInto,
} from '../../db'
import { renameOver, writeAtomic } from '../atomicWrite'
import { backupOptions, fileStamp, partialFile, pruneBackups } from './backupState'

/** The migrations failed and rolled back; `backup` is the copy from before them. */
export class MigrationFailedError extends Error {
    constructor(
        readonly backup: string,
        cause: unknown,
    ) {
        super(cause instanceof Error ? cause.message : String(cause), { cause })
        this.name = 'MigrationFailedError'
    }
}

/** The database has had migrations this version doesn't know, and would be written with the old schema. */
export class NewerDatabaseError extends Error {
    constructor(readonly unknown: string[]) {
        super(`the database has migrations this version doesn't know: ${unknown.join(', ')}`)
        this.name = 'NewerDatabaseError'
    }
}

/** By name, as Drizzle matches them: a shipped migration is never renamed or removed (docs/data.md). */
function refuseUnknown(applied: string[]) {
    const known = new Set(knownMigrations(backupOptions().migrationsFolder))
    const unknown = applied.filter((name) => !known.has(name))
    if (unknown.length) throw new NewerDatabaseError(unknown)
}

/** Read with node:sqlite, as libsql holds the file until the process ends and a restore has to replace it. */
function readApplied(file: string) {
    const { host, pathname } = pathToFileURL(file)
    // SQLite takes no host in the address, so a network folder's goes in the path.
    const url = new URL(host ? `file:////${host}${pathname}` : `file://${pathname}`)
    // Without a WAL nothing is missed, and no -wal or -shm is made beside the file.
    if (!existsSync(`${file}-wal`)) url.searchParams.set('immutable', '1')
    const db = new DatabaseSync(url, { readOnly: true })
    try {
        if (!db.prepare(HAS_MIGRATIONS_SQL).get()) return []
        const rows = db.prepare(MIGRATION_NAMES_SQL).all()
        return rows.map((row) => row.name as string)
    } finally {
        db.close()
    }
}

/** Run before anything else touches the data, a waiting restore included: that one is the newer version's too. */
export function refuseNewerDatabase() {
    const { dbFile } = backupOptions()
    if (!existsSync(dbFile)) return
    let applied: string[]
    try {
        applied = readApplied(dbFile)
    } catch (err) {
        // A waiting restore may replace a damaged file; without one, opening it reports what's wrong.
        console.warn('[startup] migrations not read before opening the database:', err)
        return
    }
    refuseUnknown(applied)
}

/** The app version that last opened the database, for the backup's name. */
async function lastVersion() {
    const text = await readFile(backupOptions().appVersionFile, 'utf8').catch(() => '')
    return text.trim().replace(/[^\w.-]/g, '_') || 'unknown'
}

async function backUpDatabase() {
    const partial = await partialFile()
    const target = path.join(
        backupOptions().backupsFolder,
        `two-weeks-${await lastVersion()}-${fileStamp()}.db`,
    )
    try {
        await snapshotInto(partial)
        await renameOver(partial, target)
    } catch (err) {
        await rm(partial, { force: true }).catch(() => undefined)
        throw err
    }
    await pruneBackups('migration', target)
    return target
}

/** A backup that fails stops the start too: migrating without one is the risk it exists for. */
export async function migrateWithBackup() {
    const { migrationsFolder, appVersionFile, version } = backupOptions()
    const names = await appliedMigrations()
    // Again, for a database a restore has just put in place.
    refuseUnknown(names)
    const applied = new Set(names)
    const pending = knownMigrations(migrationsFolder).filter((name) => !applied.has(name))
    // A new database has nothing to lose.
    const backup = applied.size > 0 && pending.length > 0 ? await backUpDatabase() : null
    if (backup)
        console.log(`[backup] ${pending.length} migration(s) to run; saved a copy first:`, backup)
    try {
        await runMigrations(migrationsFolder)
    } catch (err) {
        // Once they have all committed, the failure came after them and the data did change.
        const now = new Set(await appliedMigrations())
        const failed = pending.some((name) => !now.has(name))
        throw backup && failed ? new MigrationFailedError(backup, err) : err
    }
    console.log(`[startup] migrations done, ${pending.length} applied`)
    if ((await lastVersion()) !== version)
        await writeAtomic(appVersionFile, version).catch((err: unknown) =>
            console.warn('[backup] app version not saved:', err),
        )
}
