import { nowIso } from '../clock'
import { sqliteTable, text, index, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { sql } from 'drizzle-orm'
import { applicationTrackerTable } from './applicationTracker'
import { contactTable } from './contact'

/**
 * Links a contact to an application: the recruiter, a referrer, an
 * interviewer. Owned by the tracker; a contact delete stamps its links
 * explicitly, like reference links — see contactHandler.ts.
 */
export const applicationContactTable = sqliteTable(
    'applicationContact_table',
    {
        // applicationContactId(tracker, contact), set by the handler, so two devices linking the pair make one row.
        id: text().primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        applicationTrackerId: text()
            .references(() => applicationTrackerTable.id)
            .notNull(),
        contactId: text()
            .references(() => contactTable.id)
            .notNull(),

        /** 'recruiter' | 'hiring manager' | anything the user typed */
        role: text(),
    },
    (t) => [
        // SQLite does not index foreign keys automatically.
        index('applicationContact_applicationTrackerId_idx').on(t.applicationTrackerId),
        index('applicationContact_contactId_idx').on(t.contactId),

        uniqueIndex('applicationContact_pair_unq')
            .on(t.applicationTrackerId, t.contactId)
            .where(sql`${t.objectDeleted} is null`),
    ],
)
