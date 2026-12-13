import { eq } from 'drizzle-orm'
import { writeTransaction } from '../../db'
import * as schema from '../../db/schema'
import type { PaySlot } from '../../models'
import { relinkStepPayIn } from './applicationTrackerStatusHandler'
import { relinkListingPayIn } from './jobListingHandler'
import { restoreDeleted } from './shared'

/**
 * Brings a removed package and its items back into the slot it came from, in one
 * transaction: removing pay lets go of it before the delete, so a restore that left the
 * relink to a second call could orphan it. False when there is no deleted package `id`;
 * an owner gone or holding other pay since throws, leaving the package deleted.
 */
export async function RestoreCompensationInto(owner: PaySlot, id: string): Promise<boolean> {
    return writeTransaction(async (tx) => {
        if (!(await restoreDeleted(tx, schema.compensationTable, id, 'compensation'))) return false
        await tx
            .update(schema.compensationTable)
            .set({ removedFrom: null })
            .where(eq(schema.compensationTable.id, id))
        if ('listingId' in owner) await relinkListingPayIn(tx, owner.listingId, id)
        else await relinkStepPayIn(tx, owner.stepId, id, owner.fromCompany)
        return true
    })
}
