/**
 * Which folders are resume folders (sc-372): one primary, where the app creates
 * documents, and any others. Folders can't overlap, since a document in two
 * would list twice and get two histories. A pick that holds folders already in
 * the list, or holds many files, waits for the user's yes.
 *
 * Paths here come from the folder dialog or the stored list, never the renderer:
 * the renderer only names a folder to remove or make primary, which must
 * already be in the list.
 */
import { randomBytes } from 'node:crypto'
import type { Dirent } from 'node:fs'
import { readdir, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import {
    LARGE_FOLDER_FILES,
    type FolderMove,
    type ResumeFolderChange,
    type ResumeFolderInfo,
    type ResumeFolderPick,
    type ResumeFolderRole,
} from '../../shared/resumeFolders'
import { GetDeviceSettings } from '../handlers/userHandler'
import { AppError } from '../handlers/shared'
import { isInside } from './documentPaths'
import { eq } from 'drizzle-orm'
import { writeTransaction } from '../../db'
import { nowIso } from '../../db/clock'
import { mapDeviceSettings } from '../../db/mappers'
import * as schema from '../../db/schema'
import { checkSharedIds } from './documentListing'
import { moveKnownIds } from './documentIdRepair'
import {
    AppDataFolder,
    DefaultResumeFolder,
    GetResumeFolder,
    listedRoots,
    ResumeRoots,
    type ResumeRoot,
} from './documentRoots'
import { documentStore } from './documentStoreState'

type FolderList = { primary: string | null; others: string[] }

/** A pick waiting for the user's yes; a newer pick replaces it. */
let pending: { token: string; picked: string; role: ResumeFolderRole } | null = null

async function currentList(): Promise<FolderList> {
    const device = await GetDeviceSettings()
    return { primary: device.resumeFolder, others: device.otherResumeFolders }
}

const caseInsensitive = process.platform === 'win32' || process.platform === 'darwin'

/** The folder's real path for comparing: symlinks followed where it exists, case folded where the disk ignores case. */
async function comparable(folder: string) {
    const real = await realpath(folder).catch(() => path.resolve(folder))
    return caseInsensitive ? real.toLowerCase() : real
}

/**
 * Files under `folder`, counting up to `limit + 1` and no further, so a huge
 * folder answers fast. Dot entries (`.git`, temp files) are
 * skipped like the watcher's walk, and symlinks aren't followed.
 */
export async function countFiles(folder: string, limit = LARGE_FOLDER_FILES) {
    let count = 0
    const queue = [folder]
    while (queue.length && count <= limit) {
        const dir = queue.shift()!
        let entries: Dirent[]
        try {
            entries = await readdir(dir, { withFileTypes: true })
        } catch {
            continue
        }
        for (const entry of entries) {
            if (entry.name.startsWith('.')) continue
            if (entry.isFile()) count++
            else if (entry.isDirectory()) queue.push(path.join(dir, entry.name))
            if (count > limit) break
        }
    }
    return count
}

/**
 * The list once `picked` takes `role`, and the folders it takes the place of.
 * Refuses a folder already in the list or inside one, and one holding or inside
 * the app's own data. A new primary drops the old one from the list; picking
 * one of the others as the primary moves it up.
 */
async function withFolder(list: FolderList, picked: string, role: ResumeFolderRole) {
    if (!path.isAbsolute(picked)) throw new AppError('errors.documents.resumeFolders.notAbsolute')
    const key = await comparable(picked)
    const data = AppDataFolder()
    if (data) {
        const dataKey = await comparable(data)
        if (isInside(key, dataKey))
            throw new AppError('errors.documents.resumeFolders.holdsAppData', { folder: picked })
        // The history gitdirs live under it, so a folder in there could track its own.
        if (isInside(dataKey, key))
            throw new AppError('errors.documents.resumeFolders.insideAppData', { folder: picked })
    }
    const primary = list.primary ?? DefaultResumeFolder()
    const existing = role === 'primary' ? list.others : [primary, ...list.others]
    const replaces: string[] = []
    /** An other folder picked as the primary moves up without asking; the old primary leaves, as with any Change…. */
    let promoted: string | null = null
    for (const folder of existing) {
        const other = await comparable(folder)
        if (other === key) {
            if (role !== 'primary')
                throw new AppError('errors.documents.resumeFolders.alreadyListed', { folder })
            promoted = folder
            continue
        }
        if (isInside(other, key))
            throw new AppError('errors.documents.resumeFolders.insideListed', {
                folder: picked,
                other: folder,
            })
        if (isInside(key, other)) replaces.push(folder)
    }
    const others = list.others.filter((f) => !replaces.includes(f) && f !== promoted)
    // The pick takes the primary's place when it is the primary or holds it.
    const takesPrimary = role === 'primary' || replaces.includes(primary)
    const next: FolderList = takesPrimary
        ? { primary: promoted ?? picked, others }
        : { primary: list.primary, others: [...others, picked] }
    return { next: await withDefaultAsNull(next), replaces }
}

/** The default folder is stored as null, so it follows the app's default if that ever moves. */
async function withDefaultAsNull(list: FolderList): Promise<FolderList> {
    if (list.primary === null) return list
    const isDefault = (await comparable(list.primary)) === (await comparable(DefaultResumeFolder()))
    return isDefault ? { ...list, primary: null } : list
}

/** Saves `picked` in `role` at once, or asks first when it replaces folders or holds many files. */
export async function ProposeResumeFolder(
    picked: string,
    role: ResumeFolderRole,
): Promise<ResumeFolderPick> {
    if (role !== 'primary' && role !== 'other')
        throw new AppError('errors.documents.resumeFolders.unknownRole', { role: String(role) })
    const { next, replaces } = await withFolder(await currentList(), picked, role)
    const large = (await countFiles(picked)) > LARGE_FOLDER_FILES
    if (!replaces.length && !large) return { status: 'saved', ...(await save(next)) }
    pending = { token: randomBytes(16).toString('hex'), picked, role }
    return { status: 'confirm', token: pending.token, folder: picked, replaces, large }
}

/** `ProposeResumeFolder` for a path typed rather than picked (sc-448), which a dialog would never give as a missing folder. */
export async function ProposeResumeFolderAt(folder: string, role: ResumeFolderRole) {
    if (!path.isAbsolute(folder)) throw new AppError('errors.documents.resumeFolders.notAbsolute')
    if (!(await stat(folder).catch(() => null))?.isDirectory())
        throw new AppError('errors.documents.resumeFolders.notFolder', { folder })
    return ProposeResumeFolder(folder, role)
}

/** Saves the pick the user said yes to, worked out against the list as it is now. */
export async function ConfirmResumeFolder(token: string): Promise<ResumeFolderChange> {
    if (!pending || pending.token !== token)
        throw new AppError('errors.documents.resumeFolders.expired')
    const { picked, role } = pending
    pending = null
    const { next } = await withFolder(await currentList(), picked, role)
    return save(next)
}

/** Back to the default folder as the primary. */
export function UseDefaultResumeFolder() {
    return ProposeResumeFolder(DefaultResumeFolder(), 'primary')
}

/** Makes one of the other folders the primary; the primary takes its place among the others. */
export async function MakePrimaryResumeFolder(folder: string): Promise<ResumeFolderChange> {
    const list = await currentList()
    const i = list.others.indexOf(folder)
    if (i === -1)
        throw new AppError('errors.documents.resumeFolders.notListed', { folder: String(folder) })
    // The primary is created when missing, which for an unplugged drive would make a stand-in on the boot disk.
    if (!(await isFolder(folder)))
        throw new AppError('errors.documents.resumeFolders.missing', { folder })
    const others = [...list.others]
    others[i] = list.primary ?? DefaultResumeFolder()
    return save(await withDefaultAsNull({ primary: folder, others }))
}

/** Stops using one of the other folders. Its files and history stay where they are. */
export async function RemoveResumeFolder(folder: string): Promise<ResumeFolderChange> {
    const list = await currentList()
    if (!list.others.includes(folder))
        throw new AppError('errors.documents.resumeFolders.notOther', { folder: String(folder) })
    return save({ ...list, others: list.others.filter((f) => f !== folder) })
}

/** Any change drops a pick still waiting, so a yes never applies to a question asked about an older list. */
async function save(list: FolderList) {
    pending = null
    return saveResumeFolders(list.primary, list.others)
}

/** Every resume folder, the primary first, for the settings page. */
export async function ListResumeFolders(): Promise<ResumeFolderInfo[]> {
    const list = await currentList()
    // Creates the primary when it is missing, as every document call does, so a fresh install doesn't read "Not found".
    const primary = await GetResumeFolder().catch(() => list.primary ?? DefaultResumeFolder())
    const info = async (folder: string, isPrimary: boolean) => ({
        path: folder,
        primary: isPrimary,
        isDefault: isPrimary && list.primary === null,
        missing: !(await isFolder(folder)),
    })
    return Promise.all([info(primary, true), ...list.others.map((f) => info(f, false))])
}

function isFolder(folder: string) {
    return stat(folder).then(
        (s) => s.isDirectory(),
        () => false,
    )
}

/** Watches every resume folder, closing the watchers of folders no longer in the list. */
export async function WatchResumeFolder() {
    const store = documentStore()
    const { options, watchers } = store
    // Called when the folder list changes: a walk that read the old list takes no more callers.
    store.scan = null
    const { onChanges } = options
    if (!onChanges) return
    await watchers.watch(ResumeRoots, {
        onChanges: (folder, changes, mounted) => {
            for (const c of changes) if (c.type === 'renamed') moveKnownIds(folder, c.from, c.to)
            onChanges(mounted)
            if (changes.some((c) => c.type === 'added' || c.type === 'changed')) checkSharedIds()
        },
        // Learns where each id lives before anything is copied, and repairs copies made while the app was closed.
        onWatching: checkSharedIds,
    })
}

/**
 * Saves the folder list as worked out above, then watches the
 * new list. Files stay where they are. A null primary is the default folder.
 * The moves let the renderer follow paths it keeps, like its stored tabs.
 */
export async function saveResumeFolders(
    primary: string | null,
    others: string[],
): Promise<ResumeFolderChange> {
    const before = await listedRoots()
    const deviceSettings = await writeTransaction(async (tx) => {
        const [row] = await tx
            .update(schema.deviceSettingsTable)
            .set({
                resumeFolder: primary,
                otherResumeFolders: JSON.stringify(others),
                objectUpdated: nowIso(),
            })
            .where(eq(schema.deviceSettingsTable.id, schema.DEVICE_SETTINGS_ID))
            .returning()
        if (!row) throw new AppError('errors.documents.documentStore.deviceSettingsNotFound')
        return mapDeviceSettings(row)
    })
    void WatchResumeFolder().catch((err: unknown) =>
        console.warn('[documents] watchers not moved to the new folders:', err),
    )
    return { deviceSettings, moves: folderMoves(before, await listedRoots()) }
}

/** Each folder whose mount changed between two lists, and each that left. */
function folderMoves(before: ResumeRoot[], after: ResumeRoot[]): FolderMove[] {
    const moves: FolderMove[] = []
    for (const old of before) {
        const now = after.find((r) => r.folder === old.folder)
        if (now?.mount === old.mount) continue
        moves.push({ from: old.mount ?? '', to: now ? (now.mount ?? '') : null })
    }
    return moves
}
