import { nowIso } from '../clock'
import { sqliteTable, text, index, check } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { sql } from 'drizzle-orm'
import { inList } from '../checks'
import { jobSearchTable } from './jobSearch'
import { JOB_SEARCH_ACTIVITY_KINDS } from '../../shared/jobSearchActivity'
import { CONTACT_METHODS } from '../../shared/contactMethod'
import { randomUUID } from 'node:crypto'

/** Work search activity that belongs to no application (sc-499), for the work search report. */
export const jobSearchActivityTable = sqliteTable(
    'jobSearchActivity_table',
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
        //A JobSearchActivityKind.
        kind: text().notNull(),
        //"Denver Tech Job Fair", "Posted resume on Indeed".
        name: text().notNull(),
        //Local midnight of the day: a report lists what happened on a day, not at a time.
        eventDate: text().notNull(), //datetime
        //An address or a link.
        location: text(),
        //A person's name or a confirmation number.
        contact: text(),
        //A ContactMethod; null when not recorded.
        contactMethod: text(),
        //Printed on the report: what was done or learned.
        notes: text(),
    },
    (t) => [
        // SQLite does not index foreign keys automatically. jobSearchId drives the delete cascade.
        index('jobSearchActivity_jobSearchId_idx').on(t.jobSearchId),
        check('jobSearchActivity_kind', sql`${t.kind} in (${inList(JOB_SEARCH_ACTIVITY_KINDS)})`),
        check(
            'jobSearchActivity_contactMethod',
            sql`${t.contactMethod} in (${inList(CONTACT_METHODS)})`,
        ),
    ],
)
