// Where backups live, installed by createServices, and the names of the files in the backups folder.
import { mkdir, readdir, rm } from 'node:fs/promises'
import path from 'node:path'
import { PURGE_AFTER_DAYS } from '../../db/purge'

export const BACKUP_FOLDERS = ['images', 'attachments', 'interviews', 'chats'] as const
export type BackupFolder = (typeof BACKUP_FOLDERS)[number]

export type BackupOptions = {
    version: string
    dbFile: string
    migrationsFolder: string
    /** The automatic copies. */
    backupsFolder: string
    /** Where a picked backup is unpacked, and waits for the restart that puts it in place. */
    restoreFolder: string
    /** Names the app version that last opened the database. */
    appVersionFile: string
    /** The folders of files the database's rows go with, by their name in a backup. */
    folders: Record<BackupFolder, string>
    /** Where the save dialog starts. */
    downloadsFolder: string
}

export type Backups = {
    readonly options: BackupOptions
    /** The token of the backup last picked for a restore. */
    opened: string | null
    /** The restore being prepared, or waiting for the quit. */
    restoring: { token: string; cancelled: boolean } | null
}

let current: Backups | null = null

export function createBackups(options: BackupOptions): Backups {
    return { options, opened: null, restoring: null }
}

export function installBackups(backups: Backups) {
    current = backups
}

export function backups() {
    if (!current) throw new Error('installBackups() has not been called')
    return current
}

export const backupOptions = () => backups().options

/** UTC, and valid in a file name on every OS; sorts as text. */
export const fileStamp = (at = new Date()) => at.toISOString().replace(/[:.]/g, '-')

const STAMP = String.raw`\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z`

/** Each kind of automatic backup: its file names, with the stamp captured, and how many are kept. */
const AUTOMATIC = {
    migration: { names: new RegExp(`^two-weeks-.+-(${STAMP})\\.db$`), keep: 5 },
    restore: { names: new RegExp(`^before-restore-(${STAMP})\\.zip$`), keep: 3 },
} as const

/**
 * Deletes all but the newest automatic backups of one kind; other files in the folder are left alone.
 * `made` stays whatever its stamp, since a clock set back would make it the oldest.
 */
export async function pruneBackups(kind: keyof typeof AUTOMATIC, made: string) {
    const { backupsFolder } = backupOptions()
    const { names, keep } = AUTOMATIC[kind]
    const found = (await readdir(backupsFolder)).flatMap((name) => {
        const stamp = names.exec(name)?.[1]
        return stamp && name !== path.basename(made) ? [{ name, stamp }] : []
    })
    found.sort((a, b) => (a.stamp < b.stamp ? 1 : -1))
    for (const { name } of found.slice(keep - 1))
        await rm(path.join(backupsFolder, name), { force: true }).catch((err: unknown) =>
            console.warn('[backup] old backup not deleted:', err),
        )
}

/** Deletes automatic backups older than the purge of deleted rows, or they would keep what it removes for good. */
export async function ExpireBackups(now = new Date()) {
    const { backupsFolder } = backupOptions()
    const cutoff = fileStamp(new Date(now.getTime() - PURGE_AFTER_DAYS * 24 * 60 * 60 * 1000))
    let removed = 0
    for (const name of await readdir(backupsFolder).catch(() => [])) {
        const stamp = Object.values(AUTOMATIC).flatMap(
            ({ names }) => names.exec(name)?.[1] ?? [],
        )[0]
        if (!stamp || stamp >= cutoff) continue
        try {
            await rm(path.join(backupsFolder, name), { force: true })
            removed++
        } catch (err) {
            console.warn('[backup] old backup not deleted:', err)
        }
    }
    return removed
}

export const PARTIAL = '.partial'

/** A path in the backups folder for a file still being written. */
export async function partialFile() {
    const { backupsFolder } = backupOptions()
    await mkdir(backupsFolder, { recursive: true })
    return path.join(backupsFolder, `${fileStamp()}${PARTIAL}`)
}

// SQLite keeps a journal beside a snapshot it is changing.
const PARTIAL_NAME = /\.partial(?:-journal|-wal|-shm)?$/

/** Deletes partial files a crash left. Only at startup, when nothing is being written. */
export async function clearPartialFiles() {
    const { backupsFolder } = backupOptions()
    const names = await readdir(backupsFolder).catch(() => [])
    for (const name of names)
        if (PARTIAL_NAME.test(name))
            await rm(path.join(backupsFolder, name), { force: true }).catch(() => undefined)
}
