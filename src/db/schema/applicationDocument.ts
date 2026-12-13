import { nowIso } from '../clock'
import { sqliteTable, text, index, uniqueIndex, check } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { sql } from 'drizzle-orm'
import { inList } from '../checks'
import { applicationTrackerTable } from './applicationTracker'
import { DOCUMENT_KINDS } from '../../shared/documents'
import { randomUUID } from 'node:crypto'

/**
 * A resume or cover letter linked to an application: a file attached as a copy in
 * userData/attachments (sc-335), or a document in the resume folder by its front
 * matter id. Unlinking or deleting the application never touches the user's file.
 */
export const applicationDocumentTable = sqliteTable(
    'applicationDocument_table',
    {
        id: text()
            .$defaultFn(() => randomUUID())
            .primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        applicationTrackerId: text()
            .references(() => applicationTrackerTable.id)
            .notNull(),

        /** 'resume' | 'cover-letter' */
        kind: text().notNull(),
        /** The attached file's original name; its copy is `attachments/<id>/<fileName>`. */
        fileName: text(),
        /** sha256 of the attached copy, so attaching the same file twice is refused. */
        fileHash: text(),
        /** Front matter `id` of a document in the resume folder. */
        documentId: text(),
        /** When the user marked it sent (sc-259). */
        sentAt: text(), //datetime
        /** The history commit holding what was sent; a document link only. */
        sentCommit: text(),
        /** The document's folder path at `sentCommit`, inside `sentFolder`, to read that version. */
        sentPath: text(),
        /** The resume folder whose history holds `sentCommit` (sc-372), absolute, so the version
         *  stays readable after that folder is removed from the list. */
        sentFolder: text(),
    },
    (t) => [
        // SQLite does not index foreign keys automatically.
        index('applicationDocument_applicationTrackerId_idx').on(t.applicationTrackerId),
        check('applicationDocument_kind', sql`${t.kind} in (${inList(DOCUMENT_KINDS)})`),
        check(
            'applicationDocument_target',
            sql`(${t.fileName} is null) <> (${t.documentId} is null)`,
        ),
        check(
            'applicationDocument_file_hash',
            sql`(${t.fileName} is null) = (${t.fileHash} is null)`,
        ),
        uniqueIndex('applicationDocument_file_unq')
            .on(t.applicationTrackerId, t.fileHash)
            .where(sql`${t.objectDeleted} is null and ${t.fileHash} is not null`),
        uniqueIndex('applicationDocument_document_unq')
            .on(t.applicationTrackerId, t.documentId)
            .where(sql`${t.objectDeleted} is null and ${t.documentId} is not null`),
    ],
)
