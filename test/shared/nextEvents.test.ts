// Which next events the timeline suggests (TL-49, TL-50).
import { describe, expect, it } from 'vitest'
import type { StatusKind } from '../../src/shared/applicationStatus'
import { nextEventOptions } from '../../src/shared/nextEvents'

const NOW = new Date(2026, 5, 15, 12)
const LATER = new Date(2026, 5, 20)

type Option = { status: string; kind: StatusKind | null }

// Renamed on purpose: nothing may read a default's name.
const OPTIONS: Option[] = [
    { status: 'Bookmarked', kind: 'saved' },
    { status: 'Sent', kind: 'applied' },
    { status: 'Sent again', kind: 'applied' },
    { status: 'Call', kind: 'interview' },
    { status: 'Coffee', kind: null },
    { status: 'Technical', kind: 'interview' },
    { status: 'Onsite', kind: 'interview' },
    { status: 'Nudged', kind: 'followUp' },
    { status: 'Offered', kind: 'offer' },
    { status: 'Countered', kind: 'counter' },
    { status: 'Took it', kind: 'accepted' },
    { status: 'Silence', kind: 'ghosted' },
    { status: 'Turned down', kind: 'rejected' },
    { status: 'Pulled out', kind: 'withdrawn' },
]

type Step = { completed?: boolean | null; eventDate?: Date }

/** Suggestions after steps with these statuses, in timeline order, happened unless told otherwise. */
function after(steps: (string | [string, Step])[], options = OPTIONS, autoComplete = true) {
    const built = steps.map((s, i) => {
        const [status, over] = typeof s === 'string' ? [s, {}] : s
        const option = OPTIONS.find((o) => o.status === status)
        return {
            id: `s${i}`,
            position: `a${i}`,
            status,
            kind: option ? option.kind : 'interview',
            completed: true,
            eventDate: null,
            eventDateSetAt: null,
            eventHasTime: false,
            objectCreated: NOW,
            ...over,
        }
    })
    return nextEventOptions(built, options, autoComplete, NOW).map((o) => o.status)
}

describe('nextEventOptions', () => {
    it.each([
        [[], ['Sent']],
        [['Bookmarked'], ['Sent']],
        [
            ['Bookmarked', 'Sent'],
            ['Call', 'Technical', 'Turned down'],
        ],
        [
            ['Sent', 'Offered'],
            ['Took it', 'Countered', 'Pulled out'],
        ],
        [
            ['Offered', 'Countered'],
            ['Offered', 'Took it', 'Turned down', 'Pulled out'],
        ],
    ])('after %j offers %j', (steps, expected) => {
        expect(after(steps)).toEqual(expected)
    })

    it.each([
        ['Call', ['Technical', 'Turned down']],
        ['technical', ['Onsite', 'Turned down']],
        ['Onsite', ['Onsite', 'Offered', 'Turned down']],
        ['Not in the list', ['Onsite', 'Offered', 'Turned down']],
    ])('walks the interview statuses in list order after %s', (status, expected) => {
        expect(after(['Sent', status])).toEqual(expected)
    })

    it.each(['Silence', 'Nudged', 'Coffee'])('passes over %s for the step before', (status) => {
        expect(after(['Sent', status])).toEqual(after(['Sent']))
    })

    it('counts an upcoming step, but not one marked not happened', () => {
        const upcoming = { completed: null, eventDate: LATER }
        expect(after(['Sent', ['Onsite', upcoming]])).toEqual(after(['Sent', 'Onsite']))
        expect(after(['Sent', ['Onsite', { completed: false }]])).toEqual(after(['Sent']))
    })

    it.each(['Took it', 'Turned down', 'Pulled out'])(
        'offers nothing once %s, even with an interview to come',
        (status) => {
            expect(after(['Sent', status])).toEqual([])
            expect(
                after(['Sent', status, ['Onsite', { completed: null, eventDate: LATER }]]),
            ).toEqual([])
        },
    )

    it('counts a past step not marked either way with auto-complete off', () => {
        const unmarked = { completed: null, eventDate: new Date(2026, 5, 10) }
        expect(after(['Sent', ['Onsite', unmarked]], OPTIONS, false)).toEqual(
            after(['Sent', 'Onsite']),
        )
    })

    it('reads interview statuses sharing a name as one', () => {
        const options = [...OPTIONS, { status: 'onsite', kind: 'interview' as const }]
        expect(after(['Sent', 'Onsite'], options)).toEqual(['Onsite', 'Offered', 'Turned down'])
        const twice = options.filter((o) => o.status !== 'Call' && o.status !== 'Technical')
        expect(after(['Sent'], twice)).toEqual(['Onsite', 'Turned down'])
    })

    it('leaves out a kind the user has no status for', () => {
        const options = OPTIONS.filter((o) => o.kind !== 'counter' && o.kind !== 'interview')
        expect(after(['Offered'], options)).toEqual(['Took it', 'Pulled out'])
        expect(after(['Sent', 'Call'], options)).toEqual(['Offered', 'Turned down'])
    })
})
