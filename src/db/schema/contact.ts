import { nowIso } from '../clock'
import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { companyTable } from './company'
import { randomUUID } from 'node:crypto'

/** A person. References use it today; company and application contacts are expected to. */
export const contactTable = sqliteTable(
    'contact_table',
    {
        id: text()
            .$defaultFn(() => randomUUID())
            .primaryKey(),
        objectCreated: text().notNull().$defaultFn(nowIso), //datetime
        objectUpdated: text(), //datetime
        version: versionColumn(),
        objectDeleted: text(), //datetime

        firstName: text().notNull(),
        lastName: text(),
        email: text(),
        phone: text(),
        profileUrl: text(), //LinkedIn or similar
        notes: text(),

        jobTitle: text(),
        //Where they work now. Non-owning.
        companyId: text().references(() => companyTable.id),

        /** 'email' | 'phone' | 'linkedin' | 'text' */
        preferredContactMethod: text(),
        agreedToBeReference: integer({ mode: 'boolean' }).notNull().default(false),

        //Basename in the image store. Written only by the photo pick/clear
        //handlers, never from a create/update payload.
        photoFileName: text(),
    },
    (t) => [
        // SQLite does not index foreign keys automatically.
        index('contact_companyId_idx').on(t.companyId),
    ],
)
