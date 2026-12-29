import { nowIso } from '../clock'
import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { sql } from 'drizzle-orm'
import { jobListingTable } from './jobListing'
import { jobSearchTable } from './jobSearch'
import { navigatorFolderTable } from './navigatorFolder'
import { randomUUID } from 'node:crypto'

export const applicationTrackerTable = sqliteTable(
    'applicationTracker_table',
    {
        id: text()
            .$defaultFn(() => randomUUID())
            .primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        jobSearchId: text()
            .references(() => jobSearchTable.id)
            .notNull(),

        jobListingId: text()
            .references(() => jobListingTable.id)
            .notNull(),

        // The resume navigator folder it sits in (sc-375); null under Applications itself.
        folderId: text().references(() => navigatorFolderTable.id),

        favorite: integer({ mode: 'boolean' }).notNull().default(false),
        notes: text(),
        // How the user found the job: a value of APPLICATION_ORIGINS, or their own text.
        origin: text(),
        //When the offer-accepted celebration showed, so it shows once. Cleared when the last accepted step is deleted.
        celebratedAt: text(), //datetime
    },
    (t) => [
        // SQLite does not index foreign keys automatically. jobSearchId drives the delete cascade.
        index('applicationTracker_jobSearchId_idx').on(t.jobSearchId),
        index('applicationTracker_folderId_idx').on(t.folderId),
        // The partial index below can't serve the foreign key check a hard delete of a listing makes (sc-195).
        index('applicationTracker_jobListingId_idx').on(t.jobListingId),
        // The tracker owns its listing, so no two live trackers may share one.
        uniqueIndex('applicationTracker_jobListingId_unq')
            .on(t.jobListingId)
            .where(sql`${t.objectDeleted} is null`),
    ],
)
