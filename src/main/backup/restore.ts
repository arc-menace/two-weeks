// "Restore from file" (sc-141). A picked backup is unpacked and checked, then put in place by the next
// start, before the database opens: Windows can't replace a file libsql still holds.
import { randomUUID } from 'node:crypto'
import { existsSync, rmSync } from 'node:fs'
import { copyFile, mkdir, open, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { crc32 } from 'node:zlib'
import { createClient } from '@libsql/client'
import { strFromU8, unzipSync } from 'fflate'
import { getTableName } from 'drizzle-orm'
import { appliedMigrations, getDb, knownMigrations, migrateFile, releaseWrites } from '../../db'
import { deviceSettingsTable } from '../../db/schema'
import type { OpenedBackup } from '../../shared/backup'
import { renameOver, writeAtomic } from '../atomicWrite'
import { AppError } from '../handlers/shared'
import { BACKUP_DB, BACKUP_MANIFEST, writeBackup, type BackupManifest } from './backupFile'
import {
    BACKUP_FOLDERS,
    backupOptions,
    backups,
    clearPartialFiles,
    fileStamp,
    pruneBackups,
} from './backupState'

/** What the next start puts in place, and the copy of what it replaces. */
type Ready = { token: string; previous: string }

/** A restore that couldn't finish; `previous` is the backup of the data it was replacing. */
export class RestoreFailedError extends Error {
    constructor(
        readonly previous: string,
        cause: unknown,
    ) {
        super(cause instanceof Error ? cause.message : String(cause), { cause })
        this.name = 'RestoreFailedError'
    }
}

const readyFile = () => path.join(backupOptions().restoreFolder, 'ready')
const stagingFolder = (token: string) => path.join(backupOptions().restoreFolder, token)

const notABackup = () => new AppError('errors.backup.restore.notABackup')

/** Only the files a backup holds, and only inside its folders, whatever paths the zip names. */
function isBackupEntry(name: string) {
    if (name === BACKUP_DB) return true
    const parts = name.split('/')
    return (
        parts.length > 1 &&
        BACKUP_FOLDERS.some((folder) => folder === parts[0]) &&
        parts.every((part) => part && part !== '.' && part !== '..' && !part.includes('\\'))
    )
}

function readManifest(bytes: Uint8Array): BackupManifest {
    let raw: Partial<BackupManifest> | null
    try {
        raw = JSON.parse(strFromU8(bytes)) as Partial<BackupManifest> | null
    } catch {
        throw notABackup()
    }
    if (
        typeof raw?.version !== 'string' ||
        Number.isNaN(Date.parse(raw.createdAt ?? '')) ||
        typeof raw.files?.[BACKUP_DB] !== 'number'
    )
        throw notABackup()
    return raw as BackupManifest
}

/** fflate's error for a damaged zip is the user's file, not a bug. */
function unzip(bytes: Uint8Array, wanted: (name: string) => boolean) {
    try {
        return unzipSync(bytes, { filter: ({ name }) => wanted(name) })
    } catch {
        throw notABackup()
    }
}

async function unpackZip(source: string, staging: string): Promise<BackupManifest> {
    const bytes = await readFile(source)
    const head = unzip(bytes, (name) => name === BACKUP_MANIFEST)[BACKUP_MANIFEST]
    if (!head) throw notABackup()
    const manifest = readManifest(head)
    // Made even when the backup has none, so the restore empties the folder.
    for (const folder of BACKUP_FOLDERS) await mkdir(path.join(staging, folder))
    for (const [name, sum] of Object.entries(manifest.files)) {
        if (!isBackupEntry(name)) throw notABackup()
        // One at a time, so the unpacked files are never all in memory.
        const content = unzip(bytes, (other) => other === name)[name]
        if (!content || crc32(content) !== sum) throw notABackup()
        const target = path.join(staging, ...name.split('/'))
        await mkdir(path.dirname(target), { recursive: true })
        await writeFile(target, content)
    }
    return manifest
}

/** Refuses a damaged database, another app's, or one from a newer version, and migrates an older one. */
async function checkDatabase(file: string) {
    let applied: string[]
    const client = createClient({ url: `file:${file}` })
    try {
        const { rows } = await client.execute('PRAGMA quick_check')
        if (rows[0]?.quick_check !== 'ok') throw notABackup()
        applied = await appliedMigrations(client)
    } catch {
        throw notABackup()
    } finally {
        client.close()
    }
    if (!applied.length) throw notABackup()
    const { migrationsFolder } = backupOptions()
    const known = new Set(knownMigrations(migrationsFolder))
    if (applied.some((name) => !known.has(name))) throw new AppError('errors.backup.restore.newer')
    // Now rather than at the restart, where a failure would leave an app that can't open.
    try {
        await migrateFile(file, migrationsFolder)
    } catch (err) {
        console.error('[backup] could not migrate a backup:', err)
        throw new AppError('errors.backup.restore.migrationFailed')
    }
}

const SQLITE_HEADER = 'SQLite format 3\0'

async function isDatabase(file: string) {
    const handle = await open(file)
    try {
        const size = SQLITE_HEADER.length
        const { buffer, bytesRead } = await handle.read(Buffer.alloc(size), 0, size, 0)
        return buffer.toString('latin1', 0, bytesRead) === SQLITE_HEADER
    } finally {
        await handle.close()
    }
}

/** Unpacks and checks a backup zip, or one of the automatic `.db` copies. Changes nothing the app uses. */
export async function OpenBackup(source: string): Promise<OpenedBackup> {
    const state = backups()
    state.opened = null
    const token = randomUUID()
    const staging = stagingFolder(token)
    try {
        await mkdir(staging, { recursive: true })
        const databaseOnly = await isDatabase(source)
        let createdAt: Date
        if (databaseOnly) {
            await copyFile(source, path.join(staging, BACKUP_DB))
            createdAt = (await stat(source)).mtime
        } else {
            createdAt = new Date((await unpackZip(source, staging)).createdAt)
        }
        await checkDatabase(path.join(staging, BACKUP_DB))
        state.opened = token
        return { token, createdAt, databaseOnly }
    } catch (err) {
        // On Windows the checked database can still be held; the next start clears it.
        await rm(staging, { recursive: true, force: true }).catch(() => undefined)
        if (err instanceof AppError) throw err
        console.error('[backup] could not read a backup:', err)
        throw new AppError('errors.backup.restore.readFailed')
    }
}

/** Consent is this install's, so an old backup must not turn sharing back on (docs/telemetry.md). */
async function keepTelemetryChoice(file: string) {
    const [settings] = await getDb()
        .select({ on: deviceSettingsTable.telemetryEnabled })
        .from(deviceSettingsTable)
    const client = createClient({ url: `file:${file}` })
    try {
        await client.execute({
            sql: `UPDATE ${getTableName(deviceSettingsTable)} SET ${deviceSettingsTable.telemetryEnabled.name} = ?`,
            args: [settings?.on ? 1 : 0],
        })
    } finally {
        client.close()
    }
}

/**
 * Backs up what's here now, then has the next start put the opened backup in place. Writes wait from
 * that copy on, until the quit or cancelRestore().
 */
export async function RestoreBackup(token: string, restart: () => void): Promise<void> {
    const state = backups()
    if (token !== state.opened) throw new AppError('errors.backup.restore.closed')
    const previous = path.join(state.options.backupsFolder, `before-restore-${fileStamp()}.zip`)
    try {
        await keepTelemetryChoice(path.join(stagingFolder(token), BACKUP_DB))
        await writeBackup(previous, { holdWrites: true })
        await pruneBackups('restore', previous)
        await writeAtomic(readyFile(), JSON.stringify({ token, previous } satisfies Ready))
    } catch (err) {
        releaseWrites()
        throw err
    }
    state.opened = null
    restart()
}

export const isRestoreReady = () => existsSync(readyFile())

/** For a quit that was called off: a later one must not replace what changed since. */
export function cancelRestore() {
    rmSync(readyFile(), { force: true })
    releaseWrites()
}

async function readReady(): Promise<Ready | null> {
    const text = await readFile(readyFile(), 'utf8').catch(() => null)
    return text === null ? null : (JSON.parse(text) as Ready)
}

/** Each part leaves staging by a rename, so a start cut short here carries on at the next one. */
async function putInPlace(staging: string) {
    const { folders, dbFile } = backupOptions()
    for (const name of BACKUP_FOLDERS) {
        const from = path.join(staging, name)
        if (!existsSync(from)) continue
        // Retried, for a scanner or indexer briefly holding a file on Windows.
        await rm(folders[name], { recursive: true, force: true, maxRetries: 5 })
        await renameOver(from, folders[name])
    }
    const database = path.join(staging, BACKUP_DB)
    if (!existsSync(database)) return
    // The old database's WAL would be replayed into the new one.
    for (const suffix of ['-wal', '-shm']) await rm(dbFile + suffix, { force: true })
    await renameOver(database, dbFile)
}

/** Run before the database opens. */
export async function applyPendingRestore() {
    const { restoreFolder } = backupOptions()
    await clearPartialFiles()
    const ready = await readReady()
    if (ready) {
        try {
            await putInPlace(stagingFolder(ready.token))
        } catch (err) {
            throw new RestoreFailedError(ready.previous, err)
        }
        console.log(`[backup] restored a backup; what it replaced is in ${ready.previous}`)
    }
    await rm(readyFile(), { force: true })
    await rm(restoreFolder, { recursive: true, force: true }).catch((err: unknown) =>
        console.warn('[backup] unpacked backup not deleted:', err),
    )
}
