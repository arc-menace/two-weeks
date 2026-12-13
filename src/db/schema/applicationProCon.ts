import { nowIso } from '../clock'
import { sqliteTable, text, integer, index, check } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { sql } from 'drizzle-orm'
import { inList } from '../checks'
import { applicationTrackerTable } from './applicationTracker'
import { MAX_WEIGHT, MIN_WEIGHT, PRO_CON_SIDES } from '../../shared/prosCons'
import { randomUUID } from 'node:crypto'

/** A pro or con the user wrote on an application. Rule matches are computed, not stored. */
export const applicationProConTable = sqliteTable(
    'applicationProCon_table',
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

        /** 'pro' | 'con' */
        side: text().notNull(),
        title: text().notNull(),
        notes: text(),
        weight: integer().notNull(),
    },
    (t) => [
        // SQLite does not index foreign keys automatically.
        index('applicationProCon_applicationTrackerId_idx').on(t.applicationTrackerId),
        check('applicationProCon_side', sql`${t.side} in (${inList(PRO_CON_SIDES)})`),
        check(
            'applicationProCon_weight',
            sql`${t.weight} between ${sql.raw(String(MIN_WEIGHT))} and ${sql.raw(String(MAX_WEIGHT))}`,
        ),
    ],
)
