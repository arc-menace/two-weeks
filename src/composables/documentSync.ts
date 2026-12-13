// Where an open document's buffer stands against its file, and its render's
// progress: one pure function per event, so openDocuments.ts only feeds them
// facts read off the Monaco model.

/** `clean` always means the buffer holds the file's text. */
export type Sync =
    | { kind: 'clean' }
    | { kind: 'edited' }
    /** Another program changed the file under unsaved edits (sc-146). */
    | { kind: 'conflict'; theirs: string }
    /** Deleted or moved away by another program; the buffer is all that's left. */
    | { kind: 'missing'; editedSince: boolean }

export const CLEAN: Sync = { kind: 'clean' }
const EDITED: Sync = { kind: 'edited' }

export const isDirty = (sync: Sync) => sync.kind !== 'clean'

/** `atSaved`: the buffer is back at the version last saved or read. */
export function edited(sync: Sync, atSaved: boolean): Sync {
    switch (sync.kind) {
        case 'clean':
        case 'edited':
            return atSaved ? CLEAN : EDITED
        case 'conflict':
            return sync
        case 'missing':
            return sync.editedSince === !atSaved ? sync : { kind: 'missing', editedSince: !atSaved }
    }
}

/** `atSaved`: nothing was typed while the write ran. */
export function written(_sync: Sync, atSaved: boolean): Sync {
    return atSaved ? CLEAN : EDITED
}

export type OutsideChange = {
    theirs: string
    /** The file's text is the buffer's. */
    matchesBuffer: boolean
    /** The file's text is what was last read or written: a touch, or a move away and back. */
    sameAsLastRead: boolean
}

/** A `clean` result means the buffer takes `theirs`. */
export function changedOutside(sync: Sync, change: OutsideChange): Sync {
    if (change.matchesBuffer) return CLEAN
    if (change.sameAsLastRead) {
        if (sync.kind !== 'missing') return sync
        return sync.editedSince ? EDITED : CLEAN
    }
    if (sync.kind === 'clean' || (sync.kind === 'missing' && !sync.editedSince)) return CLEAN
    return { kind: 'conflict', theirs: change.theirs }
}

export function deletedOutside(sync: Sync, atSaved: boolean): Sync {
    return sync.kind === 'missing' ? sync : { kind: 'missing', editedSince: !atSaved }
}

export function reverted(_sync: Sync): Sync {
    return CLEAN
}

/** The edits stay and the next save overwrites the other program's. */
export function keptMine(sync: Sync): Sync {
    return sync.kind === 'conflict' ? EDITED : sync
}

/** The buffer takes the file's new text. */
export function tookTheirs(sync: Sync): Sync {
    return sync.kind === 'conflict' ? CLEAN : sync
}

/** Main supersedes renders, so several can be in flight; `pending` counts them. */
export type RenderState = { kind: 'idle' } | { kind: 'rendering'; pending: number }

export const IDLE: RenderState = { kind: 'idle' }

export function renderStarted(state: RenderState): RenderState {
    return { kind: 'rendering', pending: (state.kind === 'rendering' ? state.pending : 0) + 1 }
}

export function renderSettled(state: RenderState): RenderState {
    return state.kind === 'rendering' && state.pending > 1
        ? { kind: 'rendering', pending: state.pending - 1 }
        : IDLE
}
