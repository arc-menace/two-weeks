import { nowIso } from '../clock'
import { sqliteTable, text, index } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { jsonCheck } from '../checks'
import { workExperienceTable } from './workExperience'
import { randomUUID } from 'node:crypto'

/** One specific thing worth remembering: a project, an accomplishment, a shoutout. */
export const journalEntryTable = sqliteTable(
    'journalEntry_table',
    {
        id: text()
            .$defaultFn(() => randomUUID())
            .primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        //Owned by the experience. Nullable so an entry can stand alone (a side project).
        workExperienceId: text().references(() => workExperienceTable.id),

        /** 'project' | 'accomplishment' | 'shoutout' | anything the user typed */
        type: text().notNull(),
        title: text().notNull(),
        description: text(), //markdown

        startMonth: text(), //'yyyy-mm'
        endMonth: text(), //'yyyy-mm'

        //JSON { value, label }[]. Validated in the handler, parsed in the mapper.
        keyMetrics: text().notNull().default('[]'),
        //A fractional key (shared/orderKey.ts), not objectCreated: rows saved together tie on the stamp.
        position: text().notNull().default('a0'),
    },
    (t) => [
        // SQLite does not index foreign keys automatically. The delete cascade filters on it.
        index('journalEntry_workExperienceId_idx').on(t.workExperienceId),
        jsonCheck('journalEntry_keyMetrics', t.keyMetrics),
    ],
)
