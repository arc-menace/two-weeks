import { nowIso } from '../clock'
import { sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { randomUUID } from 'node:crypto'

export const jobSearchTable = sqliteTable('jobSearch_table', {
    id: text()
        .$defaultFn(() => randomUUID())
        .primaryKey(),
    objectCreated: text().notNull().$defaultFn(nowIso), //datetime
    objectUpdated: text(), //datetime
    version: versionColumn(),
    objectDeleted: text(), //datetime

    name: text().notNull().default('Job search'),
    //Basename of an SVG under src/assets/icons. Null shows the default icon.
    icon: text(),
    startDate: text(), //datetime
    endDate: text(), //datetime
})
