import { nowIso } from '../clock'
import { check, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { sql } from 'drizzle-orm'
import { companyTable } from './company'
import { MAX_COMMUTE_MILES, MAX_COMMUTE_MINUTES } from '../../shared/commute'
import { randomUUID } from 'node:crypto'

/**
 * An office a company's listings can name as where the job is (sc-322). The
 * commute lives here rather than on the listing: it depends only on the user's
 * home and this address, so every listing at the office shares it.
 */
export const companyLocationTable = sqliteTable(
    'companyLocation_table',
    {
        id: text()
            .$defaultFn(() => randomUUID())
            .primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        companyId: text()
            .references(() => companyTable.id)
            .notNull(),

        //"HQ", "Downtown office". Optional; the address names it otherwise.
        label: text(),
        address: text().notNull(),

        //One way, typed in by the user.
        commuteMinutes: integer(),
        commuteMiles: integer(),
    },
    (t) => [
        // SQLite does not index foreign keys automatically.
        index('companyLocation_companyId_idx').on(t.companyId),
        check(
            'companyLocation_commuteMinutes',
            sql`${t.commuteMinutes} between 0 and ${sql.raw(String(MAX_COMMUTE_MINUTES))}`,
        ),
        check(
            'companyLocation_commuteMiles',
            sql`${t.commuteMiles} between 0 and ${sql.raw(String(MAX_COMMUTE_MILES))}`,
        ),
    ],
)
