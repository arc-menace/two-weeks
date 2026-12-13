import { nowIso } from '../clock'
import { sqliteTable, text, index, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { sql } from 'drizzle-orm'
import { workExperienceTable } from './workExperience'
import { contactTable } from './contact'

/**
 * Links a contact to an experience they can vouch for. Owned by the
 * experience; a contact delete stamps its links explicitly, since OWNERSHIP
 * must stay a forest — see contactHandler.ts.
 */
export const workExperienceReferenceTable = sqliteTable(
    'workExperienceReference_table',
    {
        // workExperienceReferenceId(experience, contact), set by the handler, so two devices linking the pair make one row.
        id: text().primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        workExperienceId: text()
            .references(() => workExperienceTable.id)
            .notNull(),
        contactId: text()
            .references(() => contactTable.id)
            .notNull(),

        /** 'manager' | 'peer' | 'client' | anything the user typed */
        relationship: text(),
    },
    (t) => [
        // SQLite does not index foreign keys automatically.
        index('workExperienceReference_workExperienceId_idx').on(t.workExperienceId),
        index('workExperienceReference_contactId_idx').on(t.contactId),

        uniqueIndex('workExperienceReference_pair_unq')
            .on(t.workExperienceId, t.contactId)
            .where(sql`${t.objectDeleted} is null`),
    ],
)
