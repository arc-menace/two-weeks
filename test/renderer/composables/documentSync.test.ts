// Every sync state against every event, without Monaco (sc-360).
import { describe, expect, it } from 'vitest'
import {
    changedOutside,
    deletedOutside,
    edited,
    IDLE,
    keptMine,
    renderSettled,
    renderStarted,
    reverted,
    tookTheirs,
    written,
    type OutsideChange,
    type RenderState,
    type Sync,
} from '../../../src/composables/documentSync'

const clean: Sync = { kind: 'clean' }
const editedS: Sync = { kind: 'edited' }
const conflict: Sync = { kind: 'conflict', theirs: 'old theirs' }
const missingUnedited: Sync = { kind: 'missing', editedSince: false }
const missingEdited: Sync = { kind: 'missing', editedSince: true }
const newConflict: Sync = { kind: 'conflict', theirs: 'theirs' }

const STATES = { clean, edited: editedS, conflict, missingUnedited, missingEdited }
type State = keyof typeof STATES

const change = (over: Partial<OutsideChange>): OutsideChange => ({
    theirs: 'theirs',
    matchesBuffer: false,
    sameAsLastRead: false,
    ...over,
})

const EVENTS: Record<string, (sync: Sync) => Sync> = {
    'edited, back at saved': (s) => edited(s, true),
    'edited, away from saved': (s) => edited(s, false),
    'written, nothing typed meanwhile': (s) => written(s, true),
    'written, typed meanwhile': (s) => written(s, false),
    'changed outside to the buffer text': (s) => changedOutside(s, change({ matchesBuffer: true })),
    'changed outside to the last read text': (s) =>
        changedOutside(s, change({ sameAsLastRead: true })),
    'changed outside to new text': (s) => changedOutside(s, change({})),
    'deleted outside, at saved': (s) => deletedOutside(s, true),
    'deleted outside, away from saved': (s) => deletedOutside(s, false),
    reverted: reverted,
    'kept mine': keptMine,
    'took theirs': tookTheirs,
}

// Rows are events; columns follow STATES' order.
const EXPECTED: Record<keyof typeof EVENTS, Record<State, Sync>> = {
    'edited, back at saved': {
        clean,
        edited: clean,
        conflict,
        missingUnedited,
        missingEdited: missingUnedited,
    },
    'edited, away from saved': {
        clean: editedS,
        edited: editedS,
        conflict,
        missingUnedited: missingEdited,
        missingEdited,
    },
    'written, nothing typed meanwhile': {
        clean,
        edited: clean,
        conflict: clean,
        missingUnedited: clean,
        missingEdited: clean,
    },
    'written, typed meanwhile': {
        clean: editedS,
        edited: editedS,
        conflict: editedS,
        missingUnedited: editedS,
        missingEdited: editedS,
    },
    'changed outside to the buffer text': {
        clean,
        edited: clean,
        conflict: clean,
        missingUnedited: clean,
        missingEdited: clean,
    },
    'changed outside to the last read text': {
        clean,
        edited: editedS,
        conflict,
        missingUnedited: clean,
        missingEdited: editedS,
    },
    'changed outside to new text': {
        clean,
        edited: newConflict,
        conflict: newConflict,
        missingUnedited: clean,
        missingEdited: newConflict,
    },
    'deleted outside, at saved': {
        clean: missingUnedited,
        edited: missingUnedited,
        conflict: missingUnedited,
        missingUnedited,
        missingEdited,
    },
    'deleted outside, away from saved': {
        clean: missingEdited,
        edited: missingEdited,
        conflict: missingEdited,
        missingUnedited,
        missingEdited,
    },
    reverted: {
        clean,
        edited: clean,
        conflict: clean,
        missingUnedited: clean,
        missingEdited: clean,
    },
    'kept mine': {
        clean,
        edited: editedS,
        conflict: editedS,
        missingUnedited,
        missingEdited,
    },
    'took theirs': {
        clean,
        edited: editedS,
        conflict: clean,
        missingUnedited,
        missingEdited,
    },
}

describe('sync', () => {
    describe.each(Object.keys(EVENTS))('%s', (event) => {
        it.each(Object.keys(STATES) as State[])('from %s', (state) => {
            expect(EVENTS[event](STATES[state])).toEqual(EXPECTED[event][state])
        })
    })
})

describe('render', () => {
    const one: RenderState = { kind: 'rendering', pending: 1 }
    const two: RenderState = { kind: 'rendering', pending: 2 }

    it.each([
        ['idle', 'started', IDLE, renderStarted, one],
        ['rendering 1', 'started', one, renderStarted, two],
        ['rendering 2', 'started', two, renderStarted, { kind: 'rendering', pending: 3 }],
        ['idle', 'settled', IDLE, renderSettled, IDLE],
        ['rendering 1', 'settled', one, renderSettled, IDLE],
        ['rendering 2', 'settled', two, renderSettled, one],
    ] as const)('%s, %s', (_state, _event, from, event, to) => {
        expect(event(from)).toEqual(to)
    })
})
