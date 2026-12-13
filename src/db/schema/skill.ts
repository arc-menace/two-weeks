import { nowIso } from '../clock'
import { sqliteTable, text, integer, check, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { sql } from 'drizzle-orm'
import { MAX_SKILL_YEARS } from '../../shared/skills'

/**
 * The user's years with a skill. Journal tags point here by name rather than
 * by id, so a tag needs no row until it has years.
 */
export const skillTable = sqliteTable(
    'skill_table',
    {
        // skillId(name), set by the handler, so two devices adding a skill make one row.
        id: text().primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        name: text().notNull(),
        yearsOfExperience: integer(),
        //the user's own words, shown in the Skills section instead of where it is tagged
        note: text(),
    },
    (t) => [
        // One live row per name, ignoring case.
        uniqueIndex('skill_name_unq')
            .on(sql`lower(${t.name})`)
            .where(sql`${t.objectDeleted} is null`),
        check(
            'skill_yearsOfExperience',
            sql`${t.yearsOfExperience} between 0 and ${sql.raw(String(MAX_SKILL_YEARS))}`,
        ),
    ],
)
