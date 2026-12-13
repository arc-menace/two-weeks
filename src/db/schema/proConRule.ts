import { nowIso } from '../clock'
import { sqliteTable, text, integer, check } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { sql } from 'drizzle-orm'
import { inList, jsonCheck } from '../checks'
import { MAX_WEIGHT, MIN_WEIGHT, PRO_CON_SIDES } from '../../shared/prosCons'
import { randomUUID } from 'node:crypto'

/**
 * An auto pro or con, matched live against every application. App
 * configuration like the status options, so it carries no foreign key.
 */
export const proConRuleTable = sqliteTable(
    'proConRule_table',
    {
        id: text()
            .$defaultFn(() => randomUUID())
            .primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        /** 'pro' | 'con' */
        side: text().notNull(),
        //Null shows the condition's description.
        title: text(),
        weight: integer().notNull(),
        //JSON of shared/prosCons.ts's ProConCondition.
        condition: text().notNull(),
    },
    (t) => [
        check('proConRule_side', sql`${t.side} in (${inList(PRO_CON_SIDES)})`),
        check(
            'proConRule_weight',
            sql`${t.weight} between ${sql.raw(String(MIN_WEIGHT))} and ${sql.raw(String(MAX_WEIGHT))}`,
        ),
        jsonCheck('proConRule_condition', t.condition),
    ],
)
