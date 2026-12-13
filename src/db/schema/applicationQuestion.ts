import { nowIso } from '../clock'
import { sqliteTable, text, integer, index, check } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { sql } from 'drizzle-orm'
import { applicationTrackerTable } from './applicationTracker'
import { MAX_CHARACTER_LIMIT } from '../../shared/applicationQuestion'
import { randomUUID } from 'node:crypto'

/** A question an application's form asks, and the user's answer (sc-429). */
export const applicationQuestionTable = sqliteTable(
    'applicationQuestion_table',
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

        question: text().notNull(),
        answer: text().notNull().default(''),
        /** Null when the limit is off. */
        characterLimit: integer(),
        /** Typing stops at the limit; otherwise the extra is only highlighted. */
        blockOverLimit: integer({ mode: 'boolean' }).notNull().default(false),
    },
    (t) => [
        // SQLite does not index foreign keys automatically.
        index('applicationQuestion_applicationTrackerId_idx').on(t.applicationTrackerId),
        check(
            'applicationQuestion_characterLimit',
            // The cast refuses a fraction, which the column's integer affinity would keep as a real.
            sql`${t.characterLimit} is null or (${t.characterLimit} between 1 and ${sql.raw(String(MAX_CHARACTER_LIMIT))} and ${t.characterLimit} = cast(${t.characterLimit} as integer))`,
        ),
    ],
)
