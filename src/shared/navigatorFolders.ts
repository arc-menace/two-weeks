// The resume navigator's virtual folders (sc-375). Nothing on disk moves: a folder
// is a row, an application names its folder, and a folder lists the documents in it
// by front matter id or, for loose files and PDFs that have none, by path.
import type { Message } from '../i18n'

export const NAVIGATOR_FOLDER_SECTIONS = ['applications', 'other'] as const
export type NavigatorFolderSection = (typeof NAVIGATOR_FOLDER_SECTIONS)[number]

/** Subfolder levels under a top folder; a top folder's own child is level 1. */
export const MAX_FOLDER_DEPTH = 10
export const MAX_FOLDER_NAME_LENGTH = 100

export function isNavigatorFolderSection(value: unknown): value is NavigatorFolderSection {
    return NAVIGATOR_FOLDER_SECTIONS.includes(value as NavigatorFolderSection)
}

/** `id:<front matter id>`, or `path:<absolute path>` for a file with no id. */
export type DocumentKey = `id:${string}` | `path:${string}`

export function documentKey(entry: { id: string | null; path: string }): DocumentKey {
    return entry.id ? `id:${entry.id}` : `path:${entry.path}`
}

export function isDocumentKey(value: unknown): value is DocumentKey {
    return typeof value === 'string' && /^(id|path):./.test(value)
}

/** What can be filed into a folder: a subfolder, an application or an Other documents file. */
export type FolderItem =
    | { type: 'folder'; id: string }
    | { type: 'application'; id: string }
    | { type: 'document'; key: DocumentKey }

/** A stored list, parsed, duplicates dropped; null for anything else. */
export function readDocumentKeys(parsed: unknown): DocumentKey[] | null {
    if (!Array.isArray(parsed) || !parsed.every(isDocumentKey)) return null
    return [...new Set(parsed)]
}

type FolderLink = { id: string; parentId: string | null }

/** The folder, then its parent, up to the top; stops on a loop in the data. */
function ancestors(folders: readonly FolderLink[], id: string): FolderLink[] {
    const byId = new Map(folders.map((f) => [f.id, f]))
    const chain: FolderLink[] = []
    const seen = new Set<string>()
    for (
        let f = byId.get(id);
        f && !seen.has(f.id);
        f = f.parentId ? byId.get(f.parentId) : undefined
    ) {
        seen.add(f.id)
        chain.push(f)
    }
    return chain
}

/** Level of a folder: 1 directly under a top folder. 0 when it isn't in the list. */
export function folderDepth(folders: readonly FolderLink[], id: string): number {
    return ancestors(folders, id).length
}

/** Whether `id` is `ancestorId` or somewhere under it. */
export function isWithin(folders: readonly FolderLink[], id: string, ancestorId: string) {
    return ancestors(folders, id).some((f) => f.id === ancestorId)
}

/** Levels a folder and everything under it take: 1 for a folder with no subfolders. */
export function subtreeHeight(folders: readonly FolderLink[], id: string): number {
    const children = new Map<string, string[]>()
    for (const f of folders)
        if (f.parentId) children.set(f.parentId, [...(children.get(f.parentId) ?? []), f.id])
    const height = (at: string, seen: Set<string>): number => {
        if (seen.has(at)) return 0
        seen.add(at)
        return 1 + Math.max(0, ...(children.get(at) ?? []).map((c) => height(c, seen)))
    }
    return height(id, new Set())
}

/** Why a folder can't go under `parentId` (null: the top folder), or null when it can. */
export function folderMoveProblem(
    folders: readonly FolderLink[],
    id: string,
    parentId: string | null,
): Message | null {
    if (parentId !== null && isWithin(folders, parentId, id))
        return { key: 'shared.navigatorFolders.insideItself' }
    const parentDepth = parentId === null ? 0 : folderDepth(folders, parentId)
    if (parentDepth + subtreeHeight(folders, id) > MAX_FOLDER_DEPTH)
        return { key: 'shared.navigatorFolders.tooDeep', params: { max: MAX_FOLDER_DEPTH } }
    return null
}
