import { nowIso } from '../clock'
import { sqliteTable, text, index, check, type AnySQLiteColumn } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { sql } from 'drizzle-orm'
import { inList, jsonCheck } from '../checks'
import { jobSearchTable } from './jobSearch'
import { randomUUID } from 'node:crypto'
import {
    MAX_FOLDER_NAME_LENGTH,
    NAVIGATOR_FOLDER_SECTIONS,
    type NavigatorFolderSection,
} from '../../shared/navigatorFolders'

const quoted = (section: NavigatorFolderSection) => sql.raw(`'${section}'`)

/** A virtual folder in the resume navigator (sc-375); nothing on disk moves. */
export const navigatorFolderTable = sqliteTable(
    'navigatorFolder_table',
    {
        id: text()
            .$defaultFn(() => randomUUID())
            .primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        section: text().notNull(),
        // Applications folders go with their search; other documents' have none.
        jobSearchId: text().references(() => jobSearchTable.id),
        // Deleting a folder moves its contents up rather than cascading, so this doesn't own.
        parentId: text().references((): AnySQLiteColumn => navigatorFolderTable.id),
        name: text().notNull(),
        color: text(),
        // JSON array of `id:` / `path:` keys, since loose files and PDFs have no id to join on.
        documents: text().notNull().default('[]'),
    },
    (t) => [
        // SQLite does not index foreign keys automatically.
        index('navigatorFolder_jobSearchId_idx').on(t.jobSearchId),
        index('navigatorFolder_parentId_idx').on(t.parentId),
        check(
            'navigatorFolder_section',
            sql`${t.section} in (${inList(NAVIGATOR_FOLDER_SECTIONS)})`,
        ),
        // Only an applications folder belongs to a search.
        check(
            'navigatorFolder_jobSearchId',
            sql`(${t.section} = ${quoted('applications')}) = (${t.jobSearchId} is not null)`,
        ),
        check(
            'navigatorFolder_name',
            sql`length(${t.name}) between 1 and ${sql.raw(String(MAX_FOLDER_NAME_LENGTH))}`,
        ),
        jsonCheck('navigatorFolder_documents', t.documents),
        check(
            'navigatorFolder_color',
            sql`${t.color} is null or (length(${t.color}) = 7 and ${t.color} glob '#[0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F]')`,
        ),
    ],
)
