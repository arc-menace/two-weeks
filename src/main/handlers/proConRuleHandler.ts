import { asc } from 'drizzle-orm'
import { getDb, writeTransaction } from '../../db'
import { notDeleted } from '../../db/filters'
import * as schema from '../../db/schema'
import { mapProConRule } from '../../db/mappers'
import type { NewProConRule, ProConRuleUpdate } from '../../models'
import { isValidWeight, normalizeCondition, PRO_CON_SIDES } from '../../shared/prosCons'
import {
    AppError,
    deleteOwned,
    optionalText,
    restoreOwned,
    updateNotDeletedOrThrow,
} from './shared'
import { nowIso } from '../../db/clock'

function columns(input: NewProConRule) {
    if (!PRO_CON_SIDES.includes(input.side))
        throw new AppError('errors.data.shared.notProOrCon', { side: input.side })
    if (!isValidWeight(input.weight))
        throw new AppError('errors.data.shared.weightOutOfRange', { weight: input.weight })

    const condition = normalizeCondition(input.condition)
    if (!condition) throw new AppError('errors.data.proConRuleHandler.noValidCondition')

    return {
        side: input.side,
        title: optionalText(input.title, 'title'),
        weight: input.weight,
        condition: JSON.stringify(condition),
    }
}

export async function GetAllProConRules() {
    const rows = await getDb()
        .select()
        .from(schema.proConRuleTable)
        .where(notDeleted(schema.proConRuleTable))
        .orderBy(asc(schema.proConRuleTable.objectCreated))
    return rows.map(mapProConRule)
}

export async function CreateProConRule(input: NewProConRule) {
    const [row] = await writeTransaction((tx) =>
        tx.insert(schema.proConRuleTable).values(columns(input)).returning(),
    )
    if (!row) throw new Error('proConRule insert returned no row')
    return row.id
}

export async function UpdateProConRule(input: ProConRuleUpdate) {
    return writeTransaction((tx) =>
        updateNotDeletedOrThrow(
            tx,
            schema.proConRuleTable,
            input.id,
            { ...columns(input), objectUpdated: nowIso() },
            'proConRule',
            mapProConRule,
        ),
    )
}

// Nothing stores a match, so a deleted rule leaves nothing behind.
export async function DeleteProConRule(id: string) {
    return deleteOwned(schema.proConRuleTable, id)
}

export async function RestoreProConRule(id: string) {
    return restoreOwned(schema.proConRuleTable, id, 'proConRule')
}
