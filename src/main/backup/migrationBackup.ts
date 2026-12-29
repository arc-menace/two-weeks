// Migrates the database, copying it to the backups folder first when that would change it (sc-141).
import { readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { appliedMigrations, knownMigrations, runMigrations, snapshotInto } from '../../db'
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
    const applied = new Set(await appliedMigrations())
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
