// The path guard for the resume folder. Every path the renderer sends is
// relative to the folder and must resolve inside it, symlinks included.
import { realpath } from 'node:fs/promises'
import path from 'node:path'
import { AppError } from '../handlers/shared'

const MAX_PATH_LENGTH = 1024
const MAX_NAME_LENGTH = 255
// Characters Windows refuses in a name, so a folder synced across machines stays valid everywhere.
// eslint-disable-next-line no-control-regex
const BAD_NAME_CHARS = /[<>:"/\\|?*\u0000-\u001f]/

// Names Windows keeps for devices, with or without an extension.
const DEVICE_NAME = /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i

/** `name`, from a file made on any system, as one every system can write. */
export function portableName(name: string) {
    const safe = [...name]
        .map((char) => (BAD_NAME_CHARS.test(char) ? '_' : char))
        .join('')
        .replace(/[. ]+$/, (end) => '_'.repeat(end.length))
    return DEVICE_NAME.test(safe) ? `_${safe}` : safe
}

/** Splits a renderer path into segments. Rejects absolute paths and `..`. */
export function pathSegments(relative: unknown): string[] {
    if (typeof relative !== 'string')
        throw new AppError('errors.documents.documentPaths.pathNotText')
    if (relative.length > MAX_PATH_LENGTH)
        throw new AppError('errors.documents.documentPaths.pathTooLong')
    if (relative.includes('\0')) throw new AppError('errors.documents.documentPaths.pathInvalid')
    if (
        path.posix.isAbsolute(relative) ||
        path.win32.isAbsolute(relative) ||
        /^[a-z]:/i.test(relative)
    )
        throw new AppError('errors.documents.documentPaths.pathOutside')
    const segments = relative.split(/[\\/]/).filter((s) => s !== '' && s !== '.')
    if (segments.includes('..')) throw new AppError('errors.documents.documentPaths.pathOutside')
    return segments
}

/** The `/`-separated form the renderer sees. */
export function toRelative(segments: string[]) {
    return segments.join('/')
}

/** A renderer path's segments and those inside its resume folder, which drop the mount (sc-372). */
export function mountedSegments(relative: string, mount: string | null) {
    const full = pathSegments(relative)
    return { full, inside: mount ? full.slice(1) : full }
}

/** `inside` (a path in `mount`'s folder) as the renderer sees it. */
export function mountedPath(mount: string | null, inside: string) {
    return mount ? (inside ? `${mount}/${inside}` : mount) : inside
}

/** A single name the app creates or renames to. Hidden names are refused since the list leaves them out. */
export function checkName(name: unknown): string {
    if (typeof name !== 'string') throw new AppError('errors.documents.documentPaths.nameNotText')
    const trimmed = name.trim()
    if (!trimmed) throw new AppError('errors.documents.documentPaths.nameRequired')
    if (trimmed.length > MAX_NAME_LENGTH)
        throw new AppError('errors.documents.documentPaths.nameTooLong')
    if (BAD_NAME_CHARS.test(trimmed))
        throw new AppError('errors.documents.documentPaths.nameBadChars')
    if (trimmed.startsWith('.')) throw new AppError('errors.documents.documentPaths.nameLeadingDot')
    if (trimmed.endsWith('.')) throw new AppError('errors.documents.documentPaths.nameTrailingDot')
    return trimmed
}

/** `target` is `root` or anywhere under it. Both absolute and normalized. */
export function isInside(root: string, target: string) {
    return target === root || target.startsWith(root.endsWith(path.sep) ? root : root + path.sep)
}

/** realpath of the deepest part of `target` that exists. */
async function realExisting(target: string): Promise<string> {
    try {
        return await realpath(target)
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
        const parent = path.dirname(target)
        if (parent === target) throw err
        return path.join(await realExisting(parent), path.basename(target))
    }
}

/**
 * The absolute path for `segments` under `root`, once symlinks are followed.
 * Throws when that lands outside the root.
 */
export async function resolveInside(root: string, segments: string[]): Promise<string> {
    const realRoot = await realpath(root)
    const target = await realExisting(path.join(root, ...segments))
    if (!isInside(realRoot, target))
        throw new AppError('errors.documents.documentPaths.pathOutside')
    return path.join(root, ...segments)
}
