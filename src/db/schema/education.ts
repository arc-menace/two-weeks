import { nowIso } from '../clock'
import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { randomUUID } from 'node:crypto'

/** A school, degree or program the user attended. */
export const educationTable = sqliteTable('education_table', {
    id: text()
        .$defaultFn(() => randomUUID())
        .primaryKey(),
    objectCreated: text().notNull().$defaultFn(nowIso), //datetime
    objectUpdated: text(), //datetime
    version: versionColumn(),
    objectDeleted: text(), //datetime

    school: text().notNull(),
    degree: text(),
    fieldOfStudy: text(),
    //free text, since scales differ ("3.8/4.0", "First class")
    gpa: text(),
    description: text(), //markdown

    //'yyyy-mm'. An end month may be an expected one.
    startMonth: text(),
    endMonth: text(),
    //false when the user left without finishing; endMonth is then when they left
    graduated: integer({ mode: 'boolean' }).notNull().default(true),
})
