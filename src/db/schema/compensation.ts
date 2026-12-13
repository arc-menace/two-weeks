import { nowIso } from '../clock'
import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { jsonCheck } from '../checks'
import { randomUUID } from 'node:crypto'

/**
 * A compensation package: what something pays. Its pay streams and benefits are
 * rows in compensationItem_table.
 *
 * Free-standing on purpose. It holds no back-reference to what it describes: a
 * listing points at its stated and estimated packages, and a timeline event at
 * the offer or counter it carries. What a package is *for* belongs to the row
 * pointing at it. The one exception is `removedFrom`, read only while the package is deleted.
 */
export const compensationTable = sqliteTable(
    'compensation_table',
    {
        id: text()
            .$defaultFn(() => randomUUID())
            .primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        /** ISO 4217, for every item in the package. */
        currency: text(),
        /** Annualizes hourly pay. Null assumes 40, with a warning. */
        hoursPerWeek: integer(),
        notes: text(),
        /** The user's own yearly range, in hundredths. Set, it replaces the calculated one. */
        annualOverrideMin: integer(),
        annualOverrideMax: integer(),

        // Derived cache of expectedAnnual() (the override, else the calculated
        // expected), in hundredths. Written only by the handler, so lists can sort
        // without re-estimating.
        estimatedAnnualMin: integer(),
        estimatedAnnualMax: integer(),

        // JSON of the PaySlot a save removed it from, so `trash list` can print its restore (sc-455):
        // the owner let go of it, so nothing else records where it was. Cleared by the restore.
        removedFrom: text(),
    },
    (t) => [jsonCheck('compensation_removedFrom', t.removedFrom)],
)
