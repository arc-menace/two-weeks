import { nowIso } from '../clock'
import { sqliteTable, text, integer, index, uniqueIndex, check } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { sql } from 'drizzle-orm'
import { inList } from '../checks'
import { applicationTrackerTable } from './applicationTracker'
import { compensationTable } from './compensation'
import { randomUUID } from 'node:crypto'
import { CONTACT_METHODS } from '../../shared/contactMethod'
import { PAY_KINDS, STATUS_KINDS } from '../../shared/applicationStatus'

export const applicationTrackerStatusTable = sqliteTable(
    'applicationTrackerStatus_table',
    {
        id: text()
            .$defaultFn(() => randomUUID())
            .primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        status: text().notNull(),
        //Shown on the details timeline in place of status. Null means use status.
        title: text(),
        eventDate: text(), //datetime
        //False is all-day, so the calendar export can tell "Applied" from a 10am interview.
        eventHasTime: integer({ mode: 'boolean' }).notNull().default(false),
        //When eventDate last moved to another day: an untimed step dated ahead lasts its whole day.
        eventDateSetAt: text().$defaultFn(nowIso), //datetime
        //Length of a timed event. Null when there is no time, or for the export's one-hour default.
        durationMinutes: integer(),
        //Free text: an address or a meeting link.
        location: text(),
        //A ContactMethod, for the work search report's "How contacted". Null when not recorded.
        contactMethod: text(),
        //Timeline order within the tracker, a fractional key (shared/orderKey.ts) so a move writes
        //one row. Writes keep dated steps in date order; see shared/applicationStatus.ts.
        position: text().notNull().default('a0'),

        //The user's explicit answer to "has this happened yet", set by clicking
        //the step. Null means they have not said, and user.autoCompleteStatuses
        //decides from eventDate instead — see shared/applicationStatus.ts.
        completed: integer({ mode: 'boolean' }),

        //Copied off the chosen applicationStatusOption at create time rather
        //than referenced, so renaming or recoloring a preset later does not
        //rewrite the history it was used in. Null falls back to the timeline's
        //default dot and accent.
        icon: text(),
        color: text(), //'#rrggbb'
        //A StatusKind, copied the same way. What the stats and ghosting read.
        kind: text(),

        applicationTrackerId: text()
            .references(() => applicationTrackerTable.id)
            .notNull(),

        //The pay this event carries: an offer, a counter, the accepted terms.
        compensationId: text().references(() => compensationTable.id),
        //False when the pay is the user's own ask, so the summary skips it.
        compensationFromCompany: integer({ mode: 'boolean' }).notNull().default(true),
    },
    (t) => [
        // SQLite does not index foreign keys automatically. The delete cascade filters on applicationTrackerId
        index('applicationTrackerStatus_applicationTrackerId_idx').on(t.applicationTrackerId),
        // The partial index below can't serve the foreign key check a hard delete of a package makes (sc-195).
        index('applicationTrackerStatus_compensationId_idx').on(t.compensationId),
        uniqueIndex('applicationTrackerStatus_compensationId_unq')
            .on(t.compensationId)
            .where(sql`${t.compensationId} is not null and ${t.objectDeleted} is null`),
        // Here as well as in the handler, so a restore or import can't write pay onto an interview.
        check(
            'applicationTrackerStatus_payKind',
            sql`${t.compensationId} is null or (${t.kind} is not null and ${t.kind} in (${inList(PAY_KINDS)}))`,
        ),
        check(
            'applicationTrackerStatus_kind',
            sql`${t.kind} is null or ${t.kind} in (${inList(STATUS_KINDS)})`,
        ),
        check(
            'applicationTrackerStatus_contactMethod',
            sql`${t.contactMethod} in (${inList(CONTACT_METHODS)})`,
        ),
    ],
)
