// "Back up now" (sc-141): the database and the files its rows go with, as one zip.
import { open, readdir, rm, stat, truncate } from 'node:fs/promises'
import path from 'node:path'
import { crc32 } from 'node:zlib'
import { strToU8, Zip, ZipDeflate, ZipPassThrough } from 'fflate'
import { snapshotInto } from '../../db'
import { purgeCopy } from '../../db/purge'
import { fileWritesSettled } from '../../db/writeHold'
import { localDate } from '../../shared/calendar'
import { transcriptIdsFor } from '../ai/interviewTranscripts'
import { isAtomicTemp, renameOver } from '../atomicWrite'
import { AppError, type PickSavePath } from '../handlers/shared'
import { BACKUP_FOLDERS, backupOptions, PARTIAL, partialFile } from './backupState'

export const BACKUP_DB = 'two-weeks.db'
export const BACKUP_MANIFEST = 'backup.json'

export type BackupManifest = {
    version: string
    createdAt: string
    /** Every other file's CRC-32, since fflate doesn't check the zip's own. */
    files: Record<string, number>
}

/** Restore reads the zip whole, and Node reads at most 2 GiB at once. */
const MAX_BACKUP_BYTES = 1.9 * 1024 ** 3
const READ_CHUNK_BYTES = 1024 * 1024

type Source = { name: string; file: string; size: number }

/** Null for a file deleted since it was listed: a manual backup doesn't stop the user deleting a chat. */
const nullIfGone = (err: NodeJS.ErrnoException) => {
    if (err.code === 'ENOENT') return null
    throw err
}

/** The files under `folder`, named by their `/` path in the zip, without writes in progress. */
async function filesIn(folder: string, prefix: string): Promise<Source[]> {
    const entries = (await readdir(folder, { withFileTypes: true }).catch(nullIfGone)) ?? []
    const found: Source[] = []
    for (const entry of entries) {
        if (isAtomicTemp(entry.name)) continue
        const file = path.join(folder, entry.name)
        const name = `${prefix}/${entry.name}`
        if (entry.isDirectory()) found.push(...(await filesIn(file, name)))
        else if (entry.isFile()) {
            const info = await stat(file).catch(nullIfGone)
            if (info) found.push({ name, file, size: info.size })
        }
    }
    return found
}

/** Streams the sources into a zip, so the backup is never whole in memory. */
async function writeZip(target: string, sources: Source[]) {
    const out = await open(target, 'wx')
    try {
        let chunks: Uint8Array[] = []
        const zip = new Zip((err, chunk) => {
            if (err) throw err
            chunks.push(chunk)
        })
        const flush = async () => {
            const ready = chunks
            chunks = []
            for (const chunk of ready) await out.writeFile(chunk)
        }
        const files: BackupManifest['files'] = {}
        for (const { name, file } of sources) {
            // Opened before its entry is added, since a zip can't take one back.
            const source = await open(file).catch(name === BACKUP_DB ? undefined : nullIfGone)
            if (!source) continue
            // Images and most attached documents are compressed already.
            const entry = /\.(?:db|json)$/.test(name)
                ? new ZipDeflate(name)
                : new ZipPassThrough(name)
            zip.add(entry)
            let sum = 0
            // The stream closes the file, also when the loop throws.
            for await (const chunk of source.createReadStream({
                highWaterMark: READ_CHUNK_BYTES,
            })) {
                sum = crc32(chunk as Buffer, sum)
                entry.push(chunk as Buffer)
                await flush()
            }
            entry.push(new Uint8Array(0), true)
            files[name] = sum
            await flush()
        }
        const manifest: BackupManifest = {
            version: backupOptions().version,
            createdAt: new Date().toISOString(),
            files,
        }
        const last = new ZipDeflate(BACKUP_MANIFEST)
        zip.add(last)
        last.push(strToU8(JSON.stringify(manifest)), true)
        zip.end()
        await flush()
        await out.sync()
    } finally {
        await out.close()
    }
}

/** Takes the deleted rows out of the snapshot. Returns the ids that name the files to leave out with them. */
async function dropDeleted(snapshot: string) {
    const { purged } = await purgeCopy(snapshot)
    const ids = new Set([...purged.values()].flat())
    for (const id of await transcriptIdsFor(ids)) ids.add(id)
    return ids
}

const UUIDS = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi

/** libsql can hold a file it opened until the process ends, and Windows won't delete it then, so it is emptied. */
async function removeSnapshot(snapshot: string) {
    await rm(snapshot, { force: true })
        .catch(() => truncate(snapshot))
        .catch((err: unknown) => console.warn('[backup] snapshot not deleted:', err))
}

/**
 * Writes a whole backup to `target`, through a file beside it so a failure never leaves half of one there.
 * `keepDeleted` keeps what the user deleted but could still restore; without it their files go too.
 */
export async function writeBackup(target: string, { keepDeleted }: { keepDeleted: boolean }) {
    const { folders } = backupOptions()
    const partial = target + PARTIAL
    let snapshot: string | null = null
    try {
        snapshot = await partialFile()
        // The database first: a file added after it is an extra, where a missing one would be a broken row.
        await snapshotInto(snapshot)
        const dropped = keepDeleted ? new Set<string>() : await dropDeleted(snapshot)
        await fileWritesSettled()
        const sources = [{ name: BACKUP_DB, file: snapshot, size: (await stat(snapshot)).size }]
        for (const folder of BACKUP_FOLDERS)
            for (const source of await filesIn(folders[folder], folder))
                if (!source.name.match(UUIDS)?.some((id) => dropped.has(id))) sources.push(source)
        if (sources.reduce((sum, { size }) => sum + size, 0) > MAX_BACKUP_BYTES)
            throw new AppError('errors.backup.backupFile.tooLarge')
        await rm(partial, { force: true })
        await writeZip(partial, sources)
        await renameOver(partial, target)
    } catch (err) {
        await rm(partial, { force: true }).catch(() => undefined)
        if (err instanceof AppError) throw err
        console.error('[backup] failed:', err)
        throw new AppError('errors.backup.backupFile.saveFailed', { file: target })
    } finally {
        if (snapshot) await removeSnapshot(snapshot)
    }
}

/** False when the dialog is cancelled. */
export async function SaveBackup(pickSavePath: PickSavePath): Promise<boolean> {
    const day = localDate(new Date(), '-')
    const target = await pickSavePath(
        path.join(backupOptions().downloadsFolder, `two weeks backup ${day}.zip`),
    )
    if (!target) return false
    await writeBackup(target, { keepDeleted: false })
    return true
}
