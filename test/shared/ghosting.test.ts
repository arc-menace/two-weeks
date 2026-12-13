// When an application reads as ghosted. Dates are built with local constructors
// so every case holds in any timezone; the DST cases cross a real transition
// when the machine's zone has one.
import { describe, expect, it } from 'vitest'
import type { StatusKind } from '../../src/shared/applicationStatus'
import { ghostDate, ghostDismissed, type GhostableStatus } from '../../src/shared/ghosting'
import { keyBetween } from '../../src/shared/orderKey'

const at = (year: number, month: number, day: number, hour = 0, minute = 0) =>
    new Date(year, month - 1, day, hour, minute)

// Wednesday 14 Oct 2026, mid-afternoon.
const NOW = at(2026, 10, 14, 15)
const DAYS = 30

// Each step goes after the last one built.
let last: string | null = null

function step(
    kind: StatusKind | null,
    eventDate: Date | null,
    extra: Partial<GhostableStatus> = {},
): GhostableStatus {
    return {
        kind,
        eventDate,
        eventHasTime: false,
        completed: null,
        id: (last = keyBetween(last, null)),
        position: last,
        objectCreated: at(2026, 1, 1),
        ...extra,
    }
}

const saved = (date = at(2026, 5, 1)) => step('saved', date)
const applied = (date: Date) => step('applied', date)

describe('ghostDate', () => {
    describe('the day boundary', () => {
        it('ghosts on the Nth local day, dated that midnight', () => {
            expect(ghostDate([saved(), applied(at(2026, 9, 14, 9))], DAYS, true, NOW)).toEqual(
                at(2026, 10, 14),
            )
        })

        it('counts calendar days, not 24h steps', () => {
            const late = applied(at(2026, 9, 14, 23, 59))
            expect(ghostDate([saved(), late], DAYS, true, at(2026, 10, 14, 0, 1))).toEqual(
                at(2026, 10, 14),
            )
        })

        it('does not ghost the day before', () => {
            expect(
                ghostDate(
                    [saved(), applied(at(2026, 9, 15))],
                    DAYS,
                    true,
                    at(2026, 10, 14, 23, 59),
                ),
            ).toBeNull()
        })

        it('dates a late sweep back to the day it went quiet', () => {
            expect(ghostDate([saved(), applied(at(2026, 8, 1, 10))], DAYS, true, NOW)).toEqual(
                at(2026, 8, 31),
            )
        })

        it('works with a one day setting', () => {
            const yesterday = applied(at(2026, 10, 13, 23))
            expect(ghostDate([saved(), yesterday], 1, true, NOW)).toEqual(at(2026, 10, 14))
            expect(ghostDate([saved(), applied(at(2026, 10, 14, 1))], 1, true, NOW)).toBeNull()
        })

        it('counts calendar days across a DST change', () => {
            const quiet = [saved(), applied(at(2026, 10, 20, 23, 30))]
            expect(ghostDate(quiet, DAYS, true, at(2026, 11, 19, 0, 30))).toEqual(at(2026, 11, 19))
            expect(ghostDate(quiet, DAYS, true, at(2026, 11, 18, 23, 59))).toBeNull()
        })
    })

    describe('activity', () => {
        it('runs from the latest done step, of any kind', () => {
            const chat = step(null, at(2026, 10, 1))
            expect(ghostDate([saved(), applied(at(2026, 9, 1)), chat], DAYS, true, NOW)).toBeNull()
            expect(
                ghostDate(
                    [saved(), applied(at(2026, 8, 1)), step(null, at(2026, 9, 1))],
                    DAYS,
                    true,
                    NOW,
                ),
            ).toEqual(at(2026, 10, 1))
        })

        it('counts an undated done step at its logged time', () => {
            const undated = step('interview', null, {
                completed: true,
                objectCreated: at(2026, 9, 10, 8),
            })
            expect(ghostDate([saved(), applied(at(2026, 8, 1)), undated], DAYS, true, NOW)).toEqual(
                at(2026, 10, 10),
            )
        })

        it('ignores a past step marked not happened', () => {
            const noShow = step('interview', at(2026, 10, 1), { completed: false })
            expect(ghostDate([saved(), applied(at(2026, 9, 1)), noShow], DAYS, true, NOW)).toEqual(
                at(2026, 10, 1),
            )
        })

        it('ignores an unmarked past step with auto-complete off', () => {
            const marked = step('applied', at(2026, 9, 1), { completed: true })
            const unmarked = step('interview', at(2026, 10, 1))
            expect(ghostDate([saved(), marked, unmarked], DAYS, false, NOW)).toEqual(
                at(2026, 10, 1),
            )
        })
    })

    describe('a scheduled step holds it off', () => {
        it.each([
            ['not done yet', null],
            ['already marked done', true],
            ['marked not happened', false],
        ] as const)('a future step %s', (_label, completed) => {
            const upcoming = step('interview', at(2026, 10, 20), { completed })
            expect(
                ghostDate([saved(), applied(at(2026, 8, 1)), upcoming], DAYS, true, NOW),
            ).toBeNull()
        })

        it('a step dated earlier today', () => {
            const today = step('interview', at(2026, 10, 14, 9), { completed: false })
            expect(ghostDate([saved(), applied(at(2026, 8, 1)), today], DAYS, true, NOW)).toBeNull()
        })

        it('but not an undated step that has not happened', () => {
            const someday = step('interview', null, { completed: false })
            expect(ghostDate([saved(), applied(at(2026, 8, 1)), someday], DAYS, true, NOW)).toEqual(
                at(2026, 8, 31),
            )
        })
    })

    describe('only applications waiting on a reply', () => {
        it('never ghosts one that was only saved', () => {
            expect(ghostDate([saved(at(2026, 1, 1))], DAYS, true, NOW)).toBeNull()
        })

        it('never ghosts one with only steps of no kind', () => {
            expect(ghostDate([saved(), step(null, at(2026, 1, 1))], DAYS, true, NOW)).toBeNull()
        })

        it('ghosts one that went out through an interview with no applied step', () => {
            expect(
                ghostDate([saved(), step('interview', at(2026, 8, 1))], DAYS, true, NOW),
            ).toEqual(at(2026, 8, 31))
        })

        it('ghosts a counter left unanswered, with no applied step', () => {
            expect(ghostDate([saved(), step('counter', at(2026, 8, 1))], DAYS, true, NOW)).toEqual(
                at(2026, 8, 31),
            )
        })

        it.each(['rejected', 'withdrawn', 'ghosted'] as const)(
            'does not count a closed %s step as going out',
            (kind) => {
                const steps = [saved(), step(kind, at(2026, 7, 1)), step(null, at(2026, 8, 1))]
                expect(ghostDate(steps, DAYS, true, NOW)).toBeNull()
            },
        )

        it('ignores an applied step that has not happened', () => {
            const planned = step('applied', at(2026, 8, 1), { completed: false })
            expect(ghostDate([saved(), planned], DAYS, true, NOW)).toBeNull()
        })

        it.each(['offer', 'accepted', 'rejected', 'withdrawn', 'ghosted'] as const)(
            'never ghosts one whose current status is %s',
            (kind) => {
                const steps = [saved(), applied(at(2026, 6, 1)), step(kind, at(2026, 7, 1))]
                expect(ghostDate(steps, DAYS, true, NOW)).toBeNull()
            },
        )

        it('reads the current status in timeline order', () => {
            // Dragged after the rejection, so the chat is current.
            const rejected = step('rejected', at(2026, 7, 1))
            const chat = step(null, null, { completed: true, objectCreated: at(2026, 6, 1) })
            expect(
                ghostDate([saved(), applied(at(2026, 6, 1)), rejected, chat], DAYS, true, NOW),
            ).toEqual(at(2026, 7, 31))
        })

        it('ghosts again after a reply goes quiet', () => {
            const steps = [
                saved(),
                applied(at(2026, 6, 1)),
                step('ghosted', at(2026, 7, 1)),
                step('interview', at(2026, 8, 10)),
            ]
            expect(ghostDate(steps, DAYS, true, NOW)).toEqual(at(2026, 9, 9))
        })

        it('is null for no steps', () => {
            expect(ghostDate([], DAYS, true, NOW)).toBeNull()
        })
    })
})

describe('ghostDismissed', () => {
    const day = at(2026, 10, 14)
    const deleted = (kind: StatusKind | null, eventDate: Date | null) => ({ kind, eventDate })

    it.each([
        ['a deleted ghost on that day', [deleted('ghosted', day)], true],
        ['a deleted ghost dated later', [deleted('ghosted', at(2026, 10, 20))], true],
        ['a deleted ghost dated earlier', [deleted('ghosted', at(2026, 10, 13))], false],
        ['an undated deleted ghost', [deleted('ghosted', null)], false],
        ['another kind deleted on that day', [deleted('rejected', day)], false],
        ['nothing deleted', [], false],
    ] as const)('is %s → %s', (_label, steps, expected) => {
        expect(ghostDismissed(steps, day)).toBe(expected)
    })
})
