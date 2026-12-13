import { nowIso } from '../clock'
import { sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { versionColumn } from '../version'
import { randomUUID } from 'node:crypto'

/** A certification or license the user holds or held. */
export const certificationTable = sqliteTable('certification_table', {
    id: text()
        .$defaultFn(() => randomUUID())
        .primaryKey(),
    objectCreated: text().notNull().$defaultFn(nowIso), //datetime
    objectUpdated: text(), //datetime
    version: versionColumn(),
    objectDeleted: text(), //datetime

    name: text().notNull(),
    issuer: text(),
    credentialId: text(),
    url: text(),
    description: text(), //markdown

    //'yyyy-mm'. Null expiresMonth is one that does not expire, or unknown.
    issuedMonth: text(),
    expiresMonth: text(),
})
