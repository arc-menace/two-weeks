// The resume folders as the settings page sees them (sc-372).
import { formatList, formatNumber, t } from '../i18n'
import type { DeviceSettings } from '../models'

/** A folder holding more files than this asks before it is used: the watcher and history walk all of it. */
export const LARGE_FOLDER_FILES = 500

export type ResumeFolderInfo = {
    /** Absolute. */
    path: string
    /** Where the app creates documents. */
    primary: boolean
    /** The app's default folder, `Documents/two weeks`. */
    isDefault: boolean
    /** It isn't there now, e.g. on an unplugged drive. */
    missing: boolean
}

/**
 * How a change to the list moved each folder's paths as the renderer names them:
 * `from` is the folder's mount before ('' the primary), `to` after, null when
 * it left the list. Folders whose mount didn't change aren't listed.
 */
export type FolderMove = { from: string; to: string | null }

/** A saved change to the list, with the moves the renderer applies to paths it keeps. */
export type ResumeFolderChange = { deviceSettings: DeviceSettings; moves: FolderMove[] }

/**
 * `path` after `moves`, or null when its folder left the list. A dot-led first
 * name is a mount; anything else is in the primary, as in `resolveRelative` in documentRoots.ts.
 */
export function movedDocumentPath(path: string, moves: readonly FolderMove[]): string | null {
    const first = path.split('/')[0] ?? ''
    const mount = first.startsWith('.') ? first : ''
    const move = moves.find((m) => m.from === mount)
    if (!move) return path
    if (move.to === null) return null
    const inside = mount ? path.slice(mount.length + 1) : path
    return move.to ? (inside ? `${move.to}/${inside}` : move.to) : inside
}

/**
 * What a pick came to. A refused pick (a folder already in the list or inside
 * one) rejects with the reason instead.
 */
export type ResumeFolderPick =
    | ({ status: 'saved' } & ResumeFolderChange)
    | { status: 'cancelled' }
    /** Needs the user's yes first; `documents:confirmFolder` with the token saves it. */
    | {
          status: 'confirm'
          token: string
          folder: string
          /** Folders in the list that `folder` holds, which it takes the place of. */
          replaces: string[]
          /** It has more than `LARGE_FOLDER_FILES` files. */
          large: boolean
      }

export type ResumeFolderRole = 'primary' | 'other'

/** The question for a pick that needs a yes: the folders it takes the place of, and its size. */
export function confirmMessage(pick: Extract<ResumeFolderPick, { status: 'confirm' }>) {
    const parts: string[] = []
    if (pick.replaces.length)
        parts.push(
            t('shared.resumeFolders.replaces', {
                folder: pick.folder,
                folders: formatList(pick.replaces, 'unit'),
            }),
        )
    if (pick.large)
        parts.push(t('shared.resumeFolders.large', { count: formatNumber(LARGE_FOLDER_FILES) }))
    return parts.join(' ')
}
