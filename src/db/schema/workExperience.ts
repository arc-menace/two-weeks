import { nowIso } from '../clock'
import { sqliteTable, text, index } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { companyTable } from './company'
import { randomUUID } from 'node:crypto'

/**
 * A job the user held. A promotion is two rows pointing at the same company;
 * grouping them is the UI's job.
 */
export const workExperienceTable = sqliteTable(
    'workExperience_table',
    {
        id: text()
            .$defaultFn(() => randomUUID())
            .primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        //Non-owning: deleting the company leaves the experience, reading null.
        companyId: text().references(() => companyTable.id),
        title: text().notNull(),
        description: text(), //markdown

        //'yyyy-mm', never a datetime — see shared/journal.ts. Null endMonth is a current role.
        startMonth: text(),
        endMonth: text(),
    },
    (t) => [
        // SQLite does not index foreign keys automatically.
        index('workExperience_companyId_idx').on(t.companyId),
    ],
)
