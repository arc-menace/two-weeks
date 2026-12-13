// The undo entries most store actions record: a create or delete that its
// reverse action undoes, replaying with `noUndo`.
import { noUndo, type RecordUndo } from '../composables/undo'

type Reverse = () => boolean | Promise<boolean>

/** Undo deletes what was made, redo restores it. */
export function recordCreate(
    record: RecordUndo,
    remove: (record: RecordUndo) => boolean | Promise<boolean>,
    restore: Reverse,
) {
    record({ undo: () => remove(noUndo), redo: restore })
}

/** Only when the delete went through: undo restores it, redo deletes it again. */
export function recordDelete(
    record: RecordUndo,
    deleted: boolean,
    restore: Reverse,
    remove: (record: RecordUndo) => boolean | Promise<boolean>,
) {
    if (deleted) record({ undo: restore, redo: () => remove(noUndo) })
}

/** Runs `reveal` before each direction, so the change happens where it can be seen. */
export function revealing(record: RecordUndo, reveal: () => unknown): RecordUndo {
    return (entry) =>
        record({
            undo: async () => (await reveal(), entry.undo()),
            redo: async () => (await reveal(), entry.redo()),
        })
}
