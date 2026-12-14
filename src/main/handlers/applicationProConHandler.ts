import { writeTransaction } from '../../db'
import * as schema from '../../db/schema'
import { mapApplicationProCon } from '../../db/mappers'
import type { ApplicationProCon, NewApplicationProCon } from '../../models'
import { isValidWeight, PRO_CON_SIDES } from '../../shared/prosCons'
import {
    AppError,
    assertLive,
    deleteOwned,
    restoreOwned,
    optionalText,
    requireText,
    updateNotDeletedOrThrow,
} from './shared'
import { nowIso } from '../../db/clock'
import { track } from '../telemetry/telemetry'

function columns(input: Pick<ApplicationProCon, 'side' | 'title' | 'notes' | 'weight'>) {
    if (!PRO_CON_SIDES.includes(input.side))
        throw new AppError('errors.data.shared.notProOrCon', { side: input.side })
    if (!isValidWeight(input.weight))
        throw new AppError('errors.data.shared.weightOutOfRange', { weight: input.weight })

    return {
        side: input.side,
        title: requireText(input.title, 'title'),
        notes: optionalText(input.notes, 'notes'),
        weight: input.weight,
    }
}

export async function CreateApplicationProCon(input: NewApplicationProCon) {
    const values = columns(input)
    const id = await writeTransaction(async (tx) => {
        await assertLive(
            tx,
            schema.applicationTrackerTable,
            input.applicationTrackerId,
            'applicationTracker',
        )
        const [row] = await tx
            .insert(schema.applicationProConTable)
            .values({ ...values, applicationTrackerId: input.applicationTrackerId })
            .returning()
        if (!row) throw new Error('applicationProCon insert returned no row')
        return row.id
    })
    track('pro or con added', { side: values.side })
    return id
}

// The tracker is not re-pointed: an item stays on the application it was written on.
export async function UpdateApplicationProCon(input: ApplicationProCon) {
    return writeTransaction((tx) =>
        updateNotDeletedOrThrow(
            tx,
            schema.applicationProConTable,
            input.id,
            { ...columns(input), objectUpdated: nowIso() },
            'applicationProCon',
            mapApplicationProCon,
        ),
    )
}

export async function DeleteApplicationProCon(id: string) {
    return deleteOwned(schema.applicationProConTable, id)
}

export async function RestoreApplicationProCon(id: string) {
    return restoreOwned(schema.applicationProConTable, id, 'applicationProCon')
}
