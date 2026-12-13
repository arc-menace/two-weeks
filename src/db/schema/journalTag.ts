import { nowIso } from '../clock'
import { sqliteTable, text, index, check, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { sql } from 'drizzle-orm'
import { workExperienceTable } from './workExperience'
import { journalEntryTable } from './journalEntry'
import { educationTable } from './education'
import { certificationTable } from './certification'
import { awardTable } from './award'

/**
 * One tag on a journal row. Rows rather than a JSON column so two devices each adding a tag
 * to the same entry keep both under per-field sync. A skill's years live in `skill_table`,
 * matched by name.
 */
export const journalTagTable = sqliteTable(
    'journalTag_table',
    {
        // journalTagId(owner id, name), set by the handler, so two devices adding a tag make one row.
        id: text().primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        //One FK per owner, so each is an OWNERSHIP edge; the check keeps exactly one set.
        workExperienceId: text().references(() => workExperienceTable.id),
        journalEntryId: text().references(() => journalEntryTable.id),
        educationId: text().references(() => educationTable.id),
        certificationId: text().references(() => certificationTable.id),
        awardId: text().references(() => awardTable.id),

        name: text().notNull(),
        //Display order, a fractional key (shared/orderKey.ts) the handler assigns from array order.
        sortOrder: text().notNull().default('a0'),
    },
    (t) => [
        // SQLite does not index foreign keys automatically. The delete cascade filters on them.
        index('journalTag_workExperienceId_idx').on(t.workExperienceId),
        index('journalTag_journalEntryId_idx').on(t.journalEntryId),
        index('journalTag_educationId_idx').on(t.educationId),
        index('journalTag_certificationId_idx').on(t.certificationId),
        index('journalTag_awardId_idx').on(t.awardId),
        // One live tag per name on a row, ignoring case; a backstop for raw inserts.
        uniqueIndex('journalTag_owner_name_unq')
            .on(
                sql`coalesce(${t.workExperienceId}, ${t.journalEntryId}, ${t.educationId}, ${t.certificationId}, ${t.awardId})`,
                sql`lower(${t.name})`,
            )
            .where(sql`${t.objectDeleted} is null`),
        check(
            'journalTag_one_owner',
            sql`(${t.workExperienceId} is not null) + (${t.journalEntryId} is not null) + (${t.educationId} is not null) + (${t.certificationId} is not null) + (${t.awardId} is not null) = 1`,
        ),
    ],
)
