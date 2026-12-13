import { nowIso } from '../clock'
import { sqliteTable, text, integer, index, check } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { sql } from 'drizzle-orm'
import { inList, jsonCheck } from '../checks'
import { compensationTable } from './compensation'
import { COMPENSATION_CATEGORIES } from '../../shared/compensation'
import { randomUUID } from 'node:crypto'

/**
 * One pay stream or benefit in a package. "Base plus tips" is two rows. Most
 * kinds fit the same shape: an amount per period, a percent of something, or a
 * count (PTO days). `details` holds what only one kind needs.
 *
 * Money is integer hundredths of the package currency; percents are basis
 * points (8000 = 80%).
 */
export const compensationItemTable = sqliteTable(
    'compensationItem_table',
    {
        id: text()
            .$defaultFn(() => randomUUID())
            .primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        compensationId: text()
            .references(() => compensationTable.id)
            .notNull(),

        /** 'pay' | 'benefit'. Set explicitly so an unknown kind is still classified. */
        category: text().notNull(),
        /** Open text, known values in shared/compensation.ts. */
        kind: text().notNull(),
        label: text(),

        amountMin: integer(),
        amountMax: integer(),
        /** 'hour' | 'day' | 'week' | 'month' | 'year' | 'oneTime', open text. */
        period: text(),

        percentMin: integer(),
        percentMax: integer(),
        /** 'base' | 'revenue' | 'premium', open text. */
        percentOf: text(),

        /** PTO days, leave weeks: benefits counted rather than paid. */
        quantity: integer(),
        quantityUnit: text(),

        /** False for anything variable: tips, commission, a discretionary bonus. */
        isGuaranteed: integer({ mode: 'boolean' }).notNull().default(true),
        /** JSON object. See CompensationItemDetails. */
        details: text(),
        notes: text(),
        //Display order, a fractional key (shared/orderKey.ts) the handler assigns from array order.
        sortOrder: text().notNull().default('a0'),
    },
    (t) => [
        // SQLite does not index foreign keys automatically.
        index('compensationItem_compensationId_idx').on(t.compensationId),
        check(
            'compensationItem_category',
            sql`${t.category} in (${inList(COMPENSATION_CATEGORIES)})`,
        ),
        jsonCheck('compensationItem_details', t.details),
    ],
)
