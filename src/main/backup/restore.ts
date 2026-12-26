// "Restore from file" (sc-141). A picked backup is unpacked and checked, then put in place by the next
// start, before the database opens: Windows can't replace a file libsql still holds.
import { randomUUID } from 'node:crypto'
import { existsSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { copyFile, mkdir, open, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { crc32 } from 'node:zlib'
import { createClient } from '@libsql/client'
import { strFromU8, unzipSync, type UnzipFileFilter } from 'fflate'
import { eq, getTableName, isNotNull } from 'drizzle-orm'
import {
    appliedMigrations,
    getDb,
    hasWholeSchema,
    knownMigrations,
    migrateFile,
    withDbFile,
} from '../../db'
import { applicationDocumentTable, deviceSettingsTable } from '../../db/schema'
import { holdWrites, refuseWrites, releaseWrites } from '../../db/writeHold'
import type { OpenedBackup } from '../../shared/backup'
import { renameOver, retryLocked } from '../atomicWrite'
import { portableName } from '../documents/documentPaths'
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

/** A restore that could be neither finished nor undone; `previous` is the backup of the data it was replacing. */
export class RestoreFailedError extends Error {
    constructor(
        readonly previous: string,
        cause: unknown,
    ) {
        super(cause instanceof Error ? cause.message : String(cause), { cause })
        this.name = 'RestoreFailedError'
    }
}

const REPLACED = '-replaced'
const readyFile = () => path.join(backupOptions().restoreFolder, 'ready')
const stagingFolder = (token: string) => path.join(backupOptions().restoreFolder, token)
/** Where the data being replaced waits until all of the new is in place. */
const replacedFolder = (token: string) => stagingFolder(token) + REPLACED

/** On Windows a checked database can still be held; the next start clears it. */
const removeStaging = (token: string) =>
    rm(stagingFolder(token), { recursive: true, force: true }).catch(() => undefined)

const notABackup = () => new AppError('errors.backup.restore.notABackup')

/**
 * Where an entry goes in staging, or null for what a backup doesn't hold: only its own files, and only
 * inside its folders, whatever paths the zip names. An attached file (`attachments/<link id>/<name>`) has
 * the name the user gave it, which this system may refuse though the one the backup came from allowed it.
 */
function stagedParts(name: string) {
    if (name === BACKUP_DB) return [name]
    const parts = name.split('/')
    if (parts[0] === 'attachments' && parts.length === 3) parts[2] = portableName(parts[2]!)
    const inside =
        parts.length > 1 &&
        BACKUP_FOLDERS.some((folder) => folder === parts[0]) &&
        parts.every((part) => part && part !== '.' && part !== '..' && !part.includes('\\'))
    return inside ? parts : null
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
function unzip(bytes: Uint8Array, filter: UnzipFileFilter) {
    try {
        return unzipSync(bytes, { filter })
    } catch {
        throw notABackup()
    }
}

/** How much is unpacked at a time: file by file, fflate would search the whole zip for each one. */
const BATCH_BYTES = 32 * 1024 ** 2
/** Flushing each file is slow one at a time. */
const WRITES_AT_ONCE = 32

function batchesOf(names: string[], sizes: Map<string, number>) {
    const batches: Set<string>[] = []
    let batch = new Set<string>()
    let room = -1
    for (const name of names) {
        const size = sizes.get(name)
        if (size === undefined || !stagedParts(name)) throw notABackup()
        if (size > room) {
            batch = new Set()
            batches.push(batch)
            room = BATCH_BYTES
        }
        batch.add(name)
        room -= size
    }
    return batches
}

async function unpackZip(source: string, staging: string): Promise<BackupManifest> {
    const bytes = await readFile(source)
    const sizes = new Map<string, number>()
    const head = unzip(bytes, ({ name, originalSize }) => {
        sizes.set(name, originalSize)
        return name === BACKUP_MANIFEST
    })[BACKUP_MANIFEST]
    if (!head) throw notABackup()
    const manifest = readManifest(head)
    // Made even when the backup has none, so the restore empties the folder.
    for (const folder of BACKUP_FOLDERS) await mkdir(path.join(staging, folder))
    for (const batch of batchesOf(Object.keys(manifest.files), sizes)) {
        const contents = unzip(bytes, ({ name }) => batch.has(name))
        const names = [...batch]
        for (const name of names) {
            const content = contents[name]
            if (!content || crc32(content) !== manifest.files[name]) throw notABackup()
        }
        while (names.length)
            await Promise.all(
                names.splice(0, WRITES_AT_ONCE).map(async (name) => {
                    const target = path.join(staging, ...stagedParts(name)!)
                    await mkdir(path.dirname(target), { recursive: true })
                    // Flushed, so a power cut can't leave a restore marked ready with empty files.
                    await writeFile(target, contents[name]!, { flush: true })
                }),
            )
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
        // A copy of a live database is in WAL mode, which would leave later changes in a file beside it.
        await client.execute('PRAGMA journal_mode = DELETE')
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
    // Every start would fail on a missing table, and by then the data this replaced is only in its zip.
    if (!(await withDbFile(file, (db) => hasWholeSchema(db.$client)))) throw notABackup()
}

/**
 * Names the attached files in their rows as `stagedParts` named them on disk. A copy of the database alone goes
 * with the files already here, which have those names only if an earlier restore renamed them.
 */
async function usePortableNames(file: string, databaseOnly: boolean) {
    const table = applicationDocumentTable
    const { attachments } = backupOptions().folders
    await withDbFile(file, async (db) => {
        const rows = await db
            .select({ id: table.id, fileName: table.fileName })
            .from(table)
            .where(isNotNull(table.fileName))
        for (const { id, fileName } of rows) {
            const portable = portableName(fileName!)
            if (portable === fileName) continue
            const here = (name: string) => existsSync(path.join(attachments, id, name))
            if (databaseOnly && (here(fileName!) || !here(portable))) continue
            await db.update(table).set({ fileName: portable }).where(eq(table.id, id))
        }
    })
}

/** How much older a WAL can be than its database: a checkpoint writes the database last, and copies take time. */
const WAL_LAG_MS = 60_000

/**
 * Copies a database, and the WAL beside it: an app that crashed left its newest changes there, and
 * checkDatabase moves them into the copy. An older WAL is left out, since SQLite can't tell that it belongs to
 * an earlier copy, and would take the database back to it. Returns when the newer of the two was written.
 */
async function copyDatabase(source: string, target: string) {
    await copyFile(source, target)
    const { mtime } = await stat(source)
    const wal = `${source}-wal`
    if (!existsSync(wal)) return mtime
    const { mtime: walTime } = await stat(wal)
    if (mtime.getTime() - walTime.getTime() > WAL_LAG_MS) return mtime
    await copyFile(wal, `${target}-wal`)
    return walTime > mtime ? walTime : mtime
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
    await DiscardBackup()
    const token = randomUUID()
    const staging = stagingFolder(token)
    try {
        await mkdir(staging, { recursive: true })
        const databaseOnly = await isDatabase(source)
        const database = path.join(staging, BACKUP_DB)
        const createdAt = databaseOnly
            ? await copyDatabase(source, database)
            : new Date((await unpackZip(source, staging)).createdAt)
        await checkDatabase(database)
        await usePortableNames(database, databaseOnly)
        backups().opened = token
        return { token, createdAt, databaseOnly }
    } catch (err) {
        await removeStaging(token)
        if (err instanceof AppError) throw err
        console.error('[backup] could not read a backup:', err)
        throw new AppError('errors.backup.restore.readFailed')
    }
}

/** Deletes the opened backup's unpacked copy, once the user says no or picks another. */
export async function DiscardBackup() {
    const state = backups()
    const { opened } = state
    state.opened = null
    if (opened) await removeStaging(opened)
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

/** To the disk itself, as the unpacked files were. */
async function flush(file: string) {
    // Windows refuses to flush a file opened only for reading.
    const handle = await open(file, 'r+')
    try {
        await handle.sync()
    } finally {
        await handle.close()
    }
}

/** Synchronous, so a restore is called off either before this or after it. */
function writeReady(ready: Ready) {
    const temp = `${readyFile()}.tmp`
    writeFileSync(temp, JSON.stringify(ready), { flush: true })
    renameSync(temp, readyFile())
}

/** `recursive` only because the retries, for a file Windows briefly holds, need it. */
const removeReady = () => rmSync(readyFile(), { force: true, recursive: true, maxRetries: 5 })

/**
 * Backs up what's here now, then has the next start put the opened backup in place. Writes wait from
 * the start of that copy until the quit (settleRestore) or until it is called off (cancelRestore).
 */
export async function RestoreBackup(token: string, restart: () => void): Promise<void> {
    const state = backups()
    if (state.restoring || token !== state.opened)
        throw new AppError('errors.backup.restore.closed')
    state.opened = null
    const attempt = { token, cancelled: false }
    state.restoring = attempt
    const previous = path.join(state.options.backupsFolder, `before-restore-${fileStamp()}.zip`)
    const database = path.join(stagingFolder(token), BACKUP_DB)
    holdWrites()
    try {
        // One a start could not delete would read as this restore being ready.
        removeReady()
        await writeBackup(previous, { keepDeleted: true })
        await pruneBackups('restore', previous)
        await keepTelemetryChoice(database)
        await flush(database)
        if (attempt.cancelled) throw new AppError('errors.backup.restore.calledOff')
        writeReady({ token, previous })
    } catch (err) {
        state.restoring = null
        releaseWrites()
        await removeStaging(token)
        throw err
    }
    restart()
}

export const isRestoreReady = () => existsSync(readyFile())

/** For a quit that was called off: a later one must not replace what changed since. */
export function cancelRestore() {
    const state = backups()
    if (state.restoring) state.restoring.cancelled = true
    if (isRestoreReady()) {
        try {
            removeReady()
        } catch (err) {
            // With nothing left in staging, the next start has nothing to put in place.
            console.error('[backup] restore marker not deleted:', err)
        }
        if (state.restoring) void removeStaging(state.restoring.token)
        state.restoring = null
    }
    releaseWrites()
}

/**
 * At the quit, whether the next start restores. If so, a held write fails, since it would go into the
 * data being replaced; if not, it is saved, and a restore still being prepared is called off.
 */
export function settleRestore() {
    if (!backups().restoring || !isRestoreReady()) {
        cancelRestore()
        return false
    }
    refuseWrites(new AppError('errors.backup.restore.restarting'))
    return true
}

/**
 * Null for none, or for a damaged one, which must not keep the app from starting. One that is there but
 * can't be read does: going on would delete the folder, with what a restore cut short set aside in it.
 */
async function readReady(): Promise<Ready | null> {
    let text: string
    try {
        text = await retryLocked(() => readFile(readyFile(), 'utf8'))
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null
        throw err
    }
    try {
        const ready = JSON.parse(text) as Partial<Ready> | null
        if (ready?.token && ready.previous) return ready as Ready
    } catch {
        // Reported below.
    }
    console.warn('[backup] damaged restore marker, so nothing is restored')
    // A restore it had begun is undone, since the data set aside is about to be deleted.
    for (const name of await readdir(backupOptions().restoreFolder))
        if (name.endsWith(REPLACED)) await undoPutInPlace(name.slice(0, -REPLACED.length))
    return null
}

/** The WAL goes with its database, or it would be replayed into the new one. */
const DB_SUFFIXES = ['-wal', '-shm', '']

/** Each part of a restore: the new one, and where what it replaces is now and is set aside. */
function restoreParts(token: string) {
    const { folders, dbFile } = backupOptions()
    const staging = stagingFolder(token)
    const replaced = replacedFolder(token)
    return [
        ...BACKUP_FOLDERS.map((name) => ({
            staged: path.join(staging, name),
            current: folders[name],
            moves: [{ current: folders[name], aside: path.join(replaced, name) }],
        })),
        {
            staged: path.join(staging, BACKUP_DB),
            current: dbFile,
            moves: DB_SUFFIXES.map((suffix) => ({
                current: dbFile + suffix,
                aside: path.join(replaced, BACKUP_DB + suffix),
            })),
        },
    ]
}

/** Only renames, so a start cut short here carries on at the next one, and a failure can be undone. */
async function putInPlace(token: string) {
    const { dbFile } = backupOptions()
    await mkdir(replacedFolder(token), { recursive: true })
    for (const { staged, current, moves } of restoreParts(token)) {
        // Already moved, or not in this backup.
        if (!existsSync(staged)) continue
        for (const move of moves)
            if (existsSync(move.current)) await renameOver(move.current, move.aside)
        // An install without this folder gets an empty one set aside, so an undo knows to take the new one out.
        if (current !== dbFile) await mkdir(moves[0]!.aside, { recursive: true })
        await renameOver(staged, current)
    }
}

async function undoPutInPlace(token: string) {
    for (const { staged, current, moves } of restoreParts(token).reverse()) {
        const aside = moves.filter((move) => existsSync(move.aside))
        if (!aside.length) continue
        if (existsSync(current) && !existsSync(staged)) await renameOver(current, staged)
        for (const move of aside) await renameOver(move.aside, move.current)
    }
}

/**
 * Run before the database opens. A restore that fails is undone, so the app still opens on the data it
 * had, and why is returned. When that fails too it throws RestoreFailedError, and the next start retries.
 */
export async function applyPendingRestore(): Promise<Error | null> {
    const { restoreFolder } = backupOptions()
    await clearPartialFiles()
    const ready = await readReady()
    let failure: Error | null = null
    if (ready) {
        try {
            await putInPlace(ready.token)
            console.log(`[backup] restored a backup; what it replaced is in ${ready.previous}`)
        } catch (err) {
            failure = err instanceof Error ? err : new Error(String(err))
            console.error('[backup] restore failed, undoing it:', err)
            await undoPutInPlace(ready.token).catch((undoErr: unknown) => {
                console.error('[backup] could not undo the restore:', undoErr)
                throw new RestoreFailedError(ready.previous, err)
            })
        }
    }
    await retryLocked(() => rm(readyFile(), { force: true })).catch((err: unknown) => {
        // After an undone restore, the next start would do it again, over whatever changed by then.
        if (failure) throw err
        // After one that worked, nothing is left to put in place.
        console.warn('[backup] restore marker not deleted:', err)
    })
    await rm(restoreFolder, { recursive: true, force: true }).catch((err: unknown) =>
        console.warn('[backup] unpacked backup not deleted:', err),
    )
    return failure
}
