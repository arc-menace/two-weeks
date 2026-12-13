// The generated migrations against the drizzle schema. Nothing else notices a
// schema edit that was never `npm run db:generate`d until the app runs against
// a database that does not match the code.
import { getTableName, sql } from 'drizzle-orm'
import { getTableConfig, type SQLiteTable } from 'drizzle-orm/sqlite-core'
import { describe, expect, it } from 'vitest'
import { getDb, runMigrations } from '../../../src/db'
import { ALL_TABLES, MIGRATIONS_FOLDER, setupTestDb } from '../helpers/db'

setupTestDb()

type ColumnInfo = { name: string; notnull: number; pk: number }
type IndexInfo = { name: string; unique: number; origin: string }
type ForeignKeyInfo = { from: string; table: string; to: string }

async function pragma<T extends Record<string, unknown>>(fn: string, table: string) {
    return getDb().all<T>(sql`select * from ${sql.raw(fn)}(${table})`)
}

describe('migrations', () => {
    it('create every table in the schema, and nothing else', async () => {
        // change_log is installed after them, see db/changes.ts.
        const rows = await getDb().all<{ name: string }>(
            sql`select name from sqlite_master where type = 'table'
                and name not like 'sqlite_%' and name not like '__drizzle%'
                and name != 'change_log'`,
        )
        expect(rows.map((r) => r.name).sort()).toEqual(ALL_TABLES.map(getTableName).sort())
    })

    it('are a no-op when run again', async () => {
        await expect(runMigrations(MIGRATIONS_FOLDER)).resolves.toBeUndefined()
    })

    describe.each(ALL_TABLES.map((t) => [getTableName(t), t] as [string, SQLiteTable]))(
        '%s matches the schema',
        (name, table) => {
            const config = getTableConfig(table)

            it('columns', async () => {
                const actual = await pragma<ColumnInfo>('pragma_table_info', name)
                const expected = config.columns.map((c) => ({
                    name: c.name,
                    notNull: c.notNull || c.primary,
                    pk: c.primary,
                }))
                expect(
                    actual
                        .map((c) => ({
                            name: c.name,
                            notNull: c.notnull === 1 || c.pk > 0,
                            pk: c.pk > 0,
                        }))
                        .sort((a, b) => a.name.localeCompare(b.name)),
                ).toEqual(expected.sort((a, b) => a.name.localeCompare(b.name)))
            })

            it('indexes', async () => {
                const actual = (await pragma<IndexInfo>('pragma_index_list', name))
                    .filter((i) => i.origin === 'c')
                    .map((i) => ({ name: i.name, unique: i.unique === 1 }))
                const expected = config.indexes.map((i) => ({
                    name: i.config.name,
                    unique: i.config.unique,
                }))
                expect(actual.sort((a, b) => a.name.localeCompare(b.name))).toEqual(
                    expected.sort((a, b) => a.name.localeCompare(b.name)),
                )
            })

            it('foreign keys', async () => {
                const actual = (await pragma<ForeignKeyInfo>('pragma_foreign_key_list', name)).map(
                    (fk) => `${fk.from} -> ${fk.table}.${fk.to}`,
                )
                const expected = config.foreignKeys.map((fk) => {
                    const ref = fk.reference()
                    return `${ref.columns[0]?.name} -> ${getTableName(ref.foreignTable)}.${ref.foreignColumns[0]?.name}`
                })
                expect(actual.sort()).toEqual(expected.sort())
            })

            it('check constraints', async () => {
                const [row] = await getDb().all<{ sql: string }>(
                    sql`select sql from sqlite_master where type = 'table' and name = ${name}`,
                )
                for (const check of config.checks) {
                    expect(row?.sql).toContain(`CONSTRAINT "${check.name}"`)
                }
            })
        },
    )
})
