// Sync's stamp on every synced row (sc-330); docs/data.md has why it isn't objectUpdated.
import { text } from 'drizzle-orm/sqlite-core'
import { now } from './clock'

/** Filled by Drizzle on every builder insert and update, so no handler can write a row without moving it. */
export const versionColumn = () => text().notNull().default('').$defaultFn(now).$onUpdateFn(now)
