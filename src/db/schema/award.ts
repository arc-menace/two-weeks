import { nowIso } from '../clock'
import { index, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { workExperienceTable } from './workExperience'
import { randomUUID } from 'node:crypto'

/** An award or recognition the user received. */
export const awardTable = sqliteTable(
    'award_table',
    {
        id: text()
            .$defaultFn(() => randomUUID())
            .primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        //The job it came from, if any. Not owned: deleting the job keeps the award.
        workExperienceId: text().references(() => workExperienceTable.id),

        name: text().notNull(),
        issuer: text(),
        description: text(), //markdown

        receivedMonth: text(), //'yyyy-mm'
    },
    (t) => [index('award_workExperienceId_idx').on(t.workExperienceId)],
)
