// The shape of OWNERSHIP itself. cascade.test.ts covers what deleting does;
// this covers whether the graph can be walked and whether it accounts for
// every foreign key in the schema.
import { getTableName } from 'drizzle-orm'
import { getTableConfig } from 'drizzle-orm/sqlite-core'
import { describe, expect, it } from 'vitest'
import { NON_OWNING, OWNERSHIP, type OwnershipEdge } from '../../../src/db/ownership'
import * as schema from '../../../src/db/schema'
import { ALL_TABLES } from '../helpers/db'

/** `table.column` of the foreign key an edge follows, wherever it sits. */
function edgeKey(edge: OwnershipEdge) {
    return edge.childFk
        ? `${getTableName(edge.child)}.${edge.childFk.name}`
        : `${getTableName(edge.parent)}.${edge.parentFk.name}`
}

describe('OWNERSHIP', () => {
    // Several parentFk edges may share a child (a package hangs off listings and
    // events); each row still has one owner because the parents hold the keys and
    // assertCompensationUnclaimed refuses a second claim. A childFk child has
    // its parent's id on the row, so it gets one edge, or one nullable column per
    // kind of owner with a `<table>_one_owner` CHECK (a journal tag).
    it('gives every childFk row exactly one owner, so it stays a forest', () => {
        for (const edge of OWNERSHIP.filter((e) => e.childFk)) {
            const owners = OWNERSHIP.filter((e) => e.child === edge.child)
            if (owners.length === 1) continue
            const name = getTableName(edge.child)
            expect(
                owners.every((e) => e.childFk && !e.childFk.notNull),
                `${name} has several owners, so each owner column must be nullable`,
            ).toBe(true)
            const checks = getTableConfig(edge.child).checks.map((c) => c.name)
            expect(checks, name).toContain(`${name.replace(/_table$/, '')}_one_owner`)
        }
    })

    it('has no cycles', () => {
        const visit = (table: OwnershipEdge['parent'], path: string[]): void => {
            const name = getTableName(table)
            expect(path, `cycle through ${[...path, name].join(' -> ')}`).not.toContain(name)
            for (const edge of OWNERSHIP.filter((e) => e.parent === table)) {
                visit(edge.child, [...path, name])
            }
        }
        for (const edge of OWNERSHIP) visit(edge.parent, [])
    })

    it('follows real foreign keys', () => {
        for (const edge of OWNERSHIP) {
            const holder = edge.childFk ? edge.child : edge.parent
            const target = edge.childFk ? edge.parent : edge.child
            const fk = getTableConfig(holder).foreignKeys.find(
                (f) => f.reference().columns[0]?.name === (edge.childFk ?? edge.parentFk).name,
            )
            expect(fk, `${edgeKey(edge)} is not a foreign key`).toBeDefined()
            expect(getTableName(fk!.reference().foreignTable)).toBe(getTableName(target))
        }
    })

    it('together with NON_OWNING, accounts for every foreign key exactly once', () => {
        const declared = [...OWNERSHIP.map(edgeKey), ...NON_OWNING]
        const actual = ALL_TABLES.flatMap((table) =>
            getTableConfig(table).foreignKeys.map(
                (fk) => `${getTableName(table)}.${fk.reference().columns[0]?.name}`,
            ),
        )
        expect(declared.length, 'a key is listed twice').toBe(new Set(declared).size)
        expect(declared.sort()).toEqual(actual.sort())
    })

    it('only involves tables that can be soft-deleted', () => {
        // Every table but the singleton user and device rows is soft-deleted, which is what lets the walk stamp it.
        for (const table of ALL_TABLES) {
            const deletable = getTableConfig(table).columns.some((c) => c.name === 'objectDeleted')
            const singleton = table === schema.userTable || table === schema.deviceSettingsTable
            expect(deletable, getTableName(table)).toBe(!singleton)
        }
    })
})
