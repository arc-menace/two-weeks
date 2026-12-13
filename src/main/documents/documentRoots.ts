/**
 * The resume folders (sc-372: a primary and any others) and how a renderer path
 * resolves into one of them. Every other part of the store names a document by
 * the path this resolves.
 */
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { USER_FONTS_FOLDER } from '../../shared/documents'
import { GetDeviceSettings } from '../handlers/userHandler'
import { AppError } from '../handlers/shared'
import { entryAt } from './documentFolder'
import { fsError } from './documentErrors'
import { checkName, pathSegments, resolveInside, toRelative } from './documentPaths'
import { documentStore } from './documentStoreState'

/**
 * A resume folder (sc-372). The primary one's paths are relative to it, as before
 * there were others; each other folder's start with its mount, `.<folder name>`.
 * A dot because the list hides dot entries and `checkName` refuses them, so a
 * mount can never be the name of anything in the primary folder.
 */
export type ResumeRoot = { folder: string; mount: string | null }

/** The mount of each folder, numbered when names repeat. `.fonts` is taken, since the primary's fonts live there. */
export function mountNames(folders: readonly string[]): string[] {
    const taken = new Set([USER_FONTS_FOLDER])
    return folders.map((folder) => {
        const base = `.${path.basename(folder) || 'Folder'}`
        let name = base
        for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base} ${n}`
        taken.add(name.toLowerCase())
        return name
    })
}

/**
 * Every resume folder, the primary first, which is created if it is missing.
 * The others aren't: one that is gone may be on an unplugged drive.
 */
export async function ResumeRoots(): Promise<[ResumeRoot, ...ResumeRoot[]]> {
    const all = await listedRoots()
    try {
        await mkdir(all[0].folder, { recursive: true })
    } catch (err) {
        throw fsError(err, 'openFolder', all[0].folder)
    }
    return all
}

/** Every resume folder as stored, touching no disk, so a list change works even when the primary can't be created. */
export async function listedRoots(): Promise<[ResumeRoot, ...ResumeRoot[]]> {
    // The user's own folders go unwatched and unwritten while the tour's example shows.
    const { example } = documentStore()
    if (example) return [{ folder: example, mount: null }]
    const device = await GetDeviceSettings()
    const primary = device.resumeFolder ?? documentStore().options.defaultFolder
    const others = device.otherResumeFolders
    const mounts = mountNames(others)
    return [
        { folder: primary, mount: null },
        ...others.map((folder, i) => ({ folder, mount: mounts[i]! })),
    ]
}

/**
 * `relative` resolved in its resume folder: `segments` inside that folder (what
 * history, the watcher and `own` use), `full` and `label` as the renderer names it.
 */
export async function resolveRelative(
    relative: unknown,
    { allowRoot = false, names = false } = {},
) {
    let full = pathSegments(relative)
    const all = await ResumeRoots()
    const root = (full.length && all.find((r) => r.mount === full[0])) || all[0]
    // A dot-led first name is a mount or nothing: a stale one (its folder removed or renumbered) must not land hidden in the primary.
    if (!root.mount && full[0]?.startsWith('.'))
        throw new AppError('errors.documents.documentStore.notResumeFolder', { name: full[0] })
    let segments = root.mount ? full.slice(1) : full
    if (!segments.length && !allowRoot)
        throw full.length
            ? new AppError('errors.documents.documentStore.isResumeFolder', { name: full[0]! })
            : new AppError('errors.documents.documentStore.pathRequired')
    // A path the app is about to create: every name inside the folder is checked, the mount isn't.
    if (names) {
        segments = segments.map(checkName)
        full = root.mount ? [root.mount, ...segments] : segments
    }
    const label = toRelative(full)
    return {
        folder: root.folder,
        mount: root.mount,
        full,
        segments,
        label,
        // Only the folder itself can be missing here (the target's missing tail is allowed), e.g. an unplugged drive.
        absolute: await resolveInside(root.folder, segments).catch((err: unknown) => {
            if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
            throw new AppError('errors.documents.documentStore.folderMissing', {
                path: label,
                folder: root.folder,
            })
        }),
    }
}

export type Resolved = Awaited<ReturnType<typeof resolveRelative>>

/** The resume folder holding `relative` and the path inside it, for history (sc-372). */
export async function DocumentRoot(relative: string) {
    const { folder, mount, segments } = await resolveRelative(relative)
    return { folder, mount, inside: toRelative(segments) }
}

/** The primary folder's absolute path, created if missing. */
export async function GetResumeFolder() {
    return (await ResumeRoots())[0].folder
}

/** Every resume folder's `.fonts/` that is a real folder, the primary's first (sc-372). */
export async function UserFontFolders() {
    const found: string[] = []
    for (const { folder } of await ResumeRoots()) {
        const fonts = path.join(folder, USER_FONTS_FOLDER)
        if ((await entryAt(fonts))?.isDirectory()) found.push(fonts)
    }
    return found
}

/** The folder the app uses when the user has picked none, created on first use. */
export function DefaultResumeFolder() {
    return documentStore().options.defaultFolder
}

/** The app's data folder, when main.ts gave one. */
export function AppDataFolder() {
    return documentStore().options.dataFolder ?? null
}
