// The resume navigator's virtual folders (sc-375). Moves and deletes never touch
// a file: an application names its folder, and a folder lists its other documents.
import { and, eq, inArray } from 'drizzle-orm'
import { getDb, writeTransaction } from '../../db'
import { notDeleted } from '../../db/filters'
import * as schema from '../../db/schema'
import { mapNavigatorFolder } from '../../db/mappers'
import type { DeletedFolderContents, NavigatorFolder, NewNavigatorFolder } from '../../models'
import { isValidStatusColor } from '../../shared/applicationStatus'
import {
    folderDepth,
    folderMoveProblem,
    isDocumentKey,
    isNavigatorFolderSection,
    MAX_FOLDER_DEPTH,
    MAX_FOLDER_NAME_LENGTH,
    NAVIGATOR_FOLDER_SECTIONS,
    type DocumentKey,
    type NavigatorFolderSection,
} from '../../shared/navigatorFolders'
import {
    AppError,
    assertLive,
    notFound,
    problemError,
    requireText,
    selectAllNotDeleted,
    softDelete,
    updateNotDeletedOrThrow,
    type Tx,
} from './shared'
import { nowIso } from '../../db/clock'

const table = schema.navigatorFolderTable

function folderName(value: unknown) {
    const name = requireText(value, 'folderName')
    if (name.length > MAX_FOLDER_NAME_LENGTH)
        throw new AppError('errors.data.navigatorFolderHandler.nameTooLong')
    return name
}

function folderColor(value: unknown) {
    if (value === null || value === undefined) return null
    if (typeof value !== 'string' || !isValidStatusColor(value))
        throw new AppError('errors.data.navigatorFolderHandler.invalidColor')
    return value
}

async function liveFolders(tx: Tx) {
    return selectAllNotDeleted(tx, table, mapNavigatorFolder)
}

function findFolder(folders: NavigatorFolder[], id: string) {
    const folder = folders.find((f) => f.id === id)
    if (!folder) throw notFound('navigatorFolder', id)
    return folder
}

/** Throws unless `parentId` is a live folder in the given section and search. */
function assertSameTree(
    folders: NavigatorFolder[],
    parentId: string,
    section: NavigatorFolderSection,
    jobSearchId: string | null,
) {
    const parent = findFolder(folders, parentId)
    if (parent.section !== section || parent.jobSearchId !== jobSearchId)
        throw new AppError('errors.data.navigatorFolderHandler.differentList')
    return parent
}

async function writeDocuments(tx: Tx, id: string, documents: DocumentKey[]) {
    await tx
        .update(table)
        .set({ documents: JSON.stringify(documents), objectUpdated: nowIso() })
        .where(eq(table.id, id))
}

export async function GetAllNavigatorFolders() {
    return selectAllNotDeleted(getDb(), table, mapNavigatorFolder)
}

export async function CreateNavigatorFolder(input: NewNavigatorFolder) {
    if (!isNavigatorFolderSection(input.section))
        throw new AppError('errors.data.navigatorFolderHandler.unknownSection', {
            section: String(input.section),
            sections: NAVIGATOR_FOLDER_SECTIONS.join(', '),
        })
    const name = folderName(input.name)
    const color = folderColor(input.color)
    const jobSearchId = input.section === 'applications' ? input.jobSearchId : null
    if (input.section === 'applications' && !jobSearchId)
        throw new AppError('errors.data.navigatorFolderHandler.needsJobSearch')
    return writeTransaction(async (tx) => {
        if (jobSearchId) await assertLive(tx, schema.jobSearchTable, jobSearchId, 'jobSearch')
        if (input.parentId) {
            const folders = await liveFolders(tx)
            assertSameTree(folders, input.parentId, input.section, jobSearchId)
            if (folderDepth(folders, input.parentId) >= MAX_FOLDER_DEPTH)
                throw new AppError('errors.data.navigatorFolderHandler.tooDeep', {
                    max: MAX_FOLDER_DEPTH,
                })
        }
        const [row] = await tx
            .insert(table)
            .values({
                section: input.section,
                jobSearchId,
                parentId: input.parentId ?? null,
                name,
                color,
            })
            .returning()
        if (!row) throw new Error('navigatorFolder insert returned no row')
        return row.id
    })
}

/** Name and color only; moves go through `MoveNavigatorFolder`. */
export async function UpdateNavigatorFolder(input: Pick<NavigatorFolder, 'id' | 'name' | 'color'>) {
    const values = { name: folderName(input.name), color: folderColor(input.color) }
    return writeTransaction((tx) =>
        updateNotDeletedOrThrow(
            tx,
            table,
            input.id,
            { ...values, objectUpdated: nowIso() },
            'navigatorFolder',
            mapNavigatorFolder,
        ),
    )
}

/** Into `parentId`, or the section's top folder when null. */
export async function MoveNavigatorFolder(id: string, parentId: string | null) {
    return writeTransaction(async (tx) => {
        const folders = await liveFolders(tx)
        const folder = findFolder(folders, id)
        if (parentId) assertSameTree(folders, parentId, folder.section, folder.jobSearchId)
        const problem = folderMoveProblem(folders, id, parentId)
        if (problem) throw problemError(problem)
        return updateNotDeletedOrThrow(
            tx,
            table,
            id,
            { parentId, objectUpdated: nowIso() },
            'navigatorFolder',
            mapNavigatorFolder,
        )
    })
}

/** Into an applications folder of its own search, or Applications itself when null. */
export async function MoveApplicationToFolder(trackerId: string, folderId: string | null) {
    return writeTransaction(async (tx) => {
        const [tracker] = await tx
            .select({ jobSearchId: schema.applicationTrackerTable.jobSearchId })
            .from(schema.applicationTrackerTable)
            .where(
                and(
                    eq(schema.applicationTrackerTable.id, trackerId),
                    notDeleted(schema.applicationTrackerTable),
                ),
            )
        if (!tracker) throw notFound('applicationTracker', trackerId)
        if (folderId)
            assertSameTree(await liveFolders(tx), folderId, 'applications', tracker.jobSearchId)
        // Not objectUpdated: filing an application away isn't a change to it.
        await tx
            .update(schema.applicationTrackerTable)
            .set({ folderId })
            .where(eq(schema.applicationTrackerTable.id, trackerId))
        return true
    })
}

/** Into an other-documents folder, or Other documents itself when null. A key sits in one folder at most. */
export async function MoveDocumentToFolder(key: DocumentKey, folderId: string | null) {
    if (!isDocumentKey(key))
        throw new AppError('errors.data.navigatorFolderHandler.keyNotADocumentKey', {
            key: String(key),
        })
    return writeTransaction(async (tx) => {
        const folders = await liveFolders(tx)
        if (folderId) assertSameTree(folders, folderId, 'other', null)
        for (const f of folders)
            if (f.id !== folderId && f.documents.includes(key))
                await writeDocuments(
                    tx,
                    f.id,
                    f.documents.filter((d) => d !== key),
                )
        const into = folderId ? findFolder(folders, folderId) : null
        if (into && !into.documents.includes(key))
            await writeDocuments(tx, into.id, [...into.documents, key])
        return true
    })
}

/** After a rename or "Make document" changes the key a file is known by. */
export async function RekeyNavigatorDocument(from: DocumentKey, to: DocumentKey) {
    if (!isDocumentKey(from) || !isDocumentKey(to))
        throw new AppError('errors.data.navigatorFolderHandler.notADocumentKey')

    return writeTransaction(async (tx) => {
        for (const f of await liveFolders(tx))
            if (f.documents.includes(from))
                await writeDocuments(tx, f.id, [
                    ...new Set(f.documents.map((d) => (d === from ? to : d))),
                ])
        return true
    })
}

/**
 * Moves the folder's subfolders, applications and documents up to its parent,
 * then deletes it, so nothing in it is lost. Null when it was already gone.
 */
export async function DeleteNavigatorFolder(id: string): Promise<DeletedFolderContents | null> {
    return writeTransaction(async (tx) => {
        const folders = await liveFolders(tx)
        const folder = folders.find((f) => f.id === id)
        if (!folder) return null
        const children = folders.filter((f) => f.parentId === id).map((f) => f.id)
        if (children.length)
            await tx
                .update(table)
                .set({ parentId: folder.parentId })
                .where(inArray(table.id, children))
        const trackers = await tx
            .update(schema.applicationTrackerTable)
            .set({ folderId: folder.parentId })
            .where(
                and(
                    eq(schema.applicationTrackerTable.folderId, id),
                    notDeleted(schema.applicationTrackerTable),
                ),
            )
            .returning({ id: schema.applicationTrackerTable.id })
        const parent = folder.parentId ? findFolder(folders, folder.parentId) : null
        if (parent && folder.documents.length)
            await writeDocuments(tx, parent.id, [
                ...new Set([...parent.documents, ...folder.documents]),
            ])
        await softDelete(tx, table, id)
        return {
            folderIds: children,
            trackerIds: trackers.map((t) => t.id),
            documents: folder.documents,
        }
    })
}

/** Undoes a delete: the folder comes back with what it held, wherever that is now. */
export async function RestoreNavigatorFolder(id: string, contents: DeletedFolderContents) {
    return writeTransaction(async (tx) => {
        const [row] = await tx.select().from(table).where(eq(table.id, id))
        if (!row || row.objectDeleted === null) return false
        if (row.jobSearchId)
            await assertLive(tx, schema.jobSearchTable, row.jobSearchId, 'jobSearch')
        const folders = await liveFolders(tx)
        // A parent deleted since goes back under the top folder rather than under nothing.
        const parentId =
            row.parentId && folders.some((f) => f.id === row.parentId) ? row.parentId : null
        await tx.update(table).set({ objectDeleted: null, parentId }).where(eq(table.id, id))
        const childIds = contents.folderIds.filter((c) => folders.some((f) => f.id === c))
        if (childIds.length)
            await tx.update(table).set({ parentId: id }).where(inArray(table.id, childIds))
        if (contents.trackerIds.length)
            await tx
                .update(schema.applicationTrackerTable)
                .set({ folderId: id })
                .where(
                    and(
                        inArray(schema.applicationTrackerTable.id, contents.trackerIds),
                        eq(schema.applicationTrackerTable.jobSearchId, row.jobSearchId ?? ''),
                    ),
                )
        const keys = contents.documents.filter(isDocumentKey)
        if (keys.length) {
            for (const f of folders)
                if (f.documents.some((d) => keys.includes(d)))
                    await writeDocuments(
                        tx,
                        f.id,
                        f.documents.filter((d) => !keys.includes(d)),
                    )
            await writeDocuments(tx, id, keys)
        }
        return true
    })
}
