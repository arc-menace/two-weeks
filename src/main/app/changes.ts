// The `data:changed` push: every committed write and every outside edit to the
// resume folder, whatever made it (sc-351).
import { onDataChanges } from '../../db/changes'
import { isEmptyChanges, mergeChanges, type DataChanges } from '../../shared/dataChanges'
import { emit } from './window'

/** Batched, since one action or CLI command can make several writes. */
const BATCH_MS = 50
let pending: DataChanges | null = null

export function pushDataChanged(changes: DataChanges) {
    if (isEmptyChanges(changes)) return
    if (!pending) {
        pending = {}
        setTimeout(() => {
            const batch = pending
            pending = null
            if (batch) emit('data:changed', batch)
        }, BATCH_MS)
    }
    mergeChanges(pending, changes)
}

export function announceWrites() {
    onDataChanges(pushDataChanged)
}
