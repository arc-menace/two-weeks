// Query fragments shared by the handlers, so the same rule is not rewritten per call site
import { isNull } from 'drizzle-orm'
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core'

/** For the SQL builder: `db.select().from(t).where(notDeleted(t))`. */
export function notDeleted(table: { objectDeleted: SQLiteColumn }) {
    return isNull(table.objectDeleted)
}

/**
 * For relational queries: `findMany({ where: NOT_DELETED })`, or combined with
 * other filters as `where: { id, ...NOT_DELETED }`. Also valid inside `with`,
 * which is how nested relations get filtered.
 */
export const NOT_DELETED = { objectDeleted: { isNull: true } } as const
