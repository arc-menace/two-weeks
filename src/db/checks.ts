// Helpers for CHECK constraints. A bind parameter can't sit in a CHECK, so literals go in as DDL text.
import { sql } from 'drizzle-orm'
import { check, type SQLiteColumn } from 'drizzle-orm/sqlite-core'

/** The quoted `'a', 'b'` inside a CHECK's `in (...)`; only for the app's own constants, never input. */
export const inList = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(', '))

/** Every JSON text column has one, so malformed JSON can't be written (docs/data.md). */
export const jsonCheck = (name: string, column: SQLiteColumn) =>
    check(
        name,
        column.notNull
            ? sql`json_valid(${column})`
            : sql`${column} is null or json_valid(${column})`,
    )
