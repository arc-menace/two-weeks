// The applications header's search, sort and filters, by rule. A fixed
// "now" at noon, so "earlier today" and "later today" both exist.
import { describe, expect, it } from 'vitest'
import {
    boardColumns,
    currentStatus,
    currentStatusOptions,
    defaultApplicationFilter,
    defaultStatusFilter,
    filterApplications,
    isKeyExcluded,
    isStatusExcluded,
    showAllStatuses,
    toggleStatus,
    type StatusFilter,
    isSavedOnly,
    moveKey,
    orderStatuses,
    nextEventDate,
    sameColumns,
    sameTrackers,
    sortDirection,
    sortTitle,
    type ApplicationFilter,
} from '../../../src/composables/applicationFilter'
import { lastUpdated, type StatusKind } from '../../../src/shared/applicationStatus'
import type { ApplicationTracker, Compensation } from '../../../src/models'
import { annualPay, blankCompensationItem } from '../../../src/shared/compensation'
import {
    buildApplicationTracker,
    buildApplicationTrackerStatus,
    buildCompany,
    buildCompensation,
    buildJobListing,
} from '../helpers/models'

const now = new Date(2026, 5, 15, 12)
const day = (offset: number, hour = 0) => new Date(2026, 5, 15 + offset, hour)
const LONG_AGO = new Date(2026, 0, 1)

// Pinned objectCreated, since the builder's new Date() lets a clock tick between steps reorder the default "updated" sort (sc-473).
const step = (overrides: Parameters<typeof buildApplicationTrackerStatus>[0] = {}) =>
    buildApplicationTrackerStatus({ objectCreated: LONG_AGO, ...overrides })

/** A package with a stated base, so the pay summary doesn't fall through it. */
function pay(
    annualMax: number | null,
    annualMin: number | null = annualMax,
    currency: string | null = 'USD',
): Compensation {
    return buildCompensation({
        objectCreated: LONG_AGO,
        currency,
        estimatedAnnualMin: annualMin,
        estimatedAnnualMax: annualMax,
        items: [
            {
                ...blankCompensationItem('pay', 'base', { amountMin: 1, period: 'year' }),
                id: crypto.randomUUID(),
            },
        ],
    })
}

function tracker(
    opts: {
        title?: string
        company?: string
        statuses?: ApplicationTracker['statuses']
        listed?: Compensation
        created?: Date
    } = {},
): ApplicationTracker {
    return buildApplicationTracker({
        objectCreated: opts.created ?? LONG_AGO,
        jobListing: buildJobListing({
            objectCreated: LONG_AGO,
            jobTitle: opts.title ?? 'Software Engineer',
            company: opts.company ? buildCompany({ name: opts.company }) : null,
            compensation: opts.listed ?? null,
        }),
        statuses: opts.statuses ?? [],
    })
}

function filter(overrides: Partial<ApplicationFilter> = {}): ApplicationFilter {
    return { ...defaultApplicationFilter(), ...overrides }
}

const titles = (trackers: ApplicationTracker[]) => trackers.map((t) => t.jobListing.jobTitle)

/** The list as sorted with pay compared in USD. */
const byPay = (list: ApplicationTracker[], f: ApplicationFilter) =>
    filterApplications(list, f, true, now, undefined, 'USD')

describe('currentStatus', () => {
    it('is the last done step in position order, not date or array order', () => {
        const t = tracker({
            statuses: [
                step({ status: 'Interview', position: 'a2', eventDate: day(-1) }),
                step({ status: 'Applied', position: 'a1', eventDate: day(-5) }),
                step({ status: 'Saved', position: 'a0', eventDate: day(-3) }),
            ],
        })
        expect(currentStatus(t, true, now)?.status).toBe('Interview')
    })

    it('skips steps that are not done yet', () => {
        const t = tracker({
            statuses: [
                step({ status: 'Applied', position: 'a0', eventDate: day(-2) }),
                step({ status: 'Interview', position: 'a1', eventDate: day(1) }),
                step({ status: 'Offer', position: 'a2', eventDate: day(-1), completed: false }),
            ],
        })
        expect(currentStatus(t, true, now)?.status).toBe('Applied')
    })

    it('counts only explicit completes with auto-complete off', () => {
        const t = tracker({
            statuses: [
                step({ status: 'Saved', position: 'a0', completed: true }),
                step({ status: 'Applied', position: 'a1', eventDate: day(-1) }),
            ],
        })
        expect(currentStatus(t, false, now)?.status).toBe('Saved')
    })

    it('is null when nothing is done', () => {
        const t = tracker({ statuses: [step({ eventDate: day(2) })] })
        expect(currentStatus(t, true, now)).toBeNull()
    })
})

describe('nextEventDate', () => {
    it('is the soonest dated step from the start of today, done or not', () => {
        const t = tracker({
            statuses: [
                step({ eventDate: day(4) }),
                step({ eventDate: day(0, 9), completed: true }),
                step({ eventDate: day(1) }),
            ],
        })
        expect(nextEventDate(t, now)).toEqual(day(0, 9))
    })

    it('ignores past and undated steps', () => {
        const t = tracker({
            statuses: [step({ eventDate: day(-1, 23) }), step({ eventDate: null })],
        })
        expect(nextEventDate(t, now)).toBeNull()
    })
})

describe('annualPay', () => {
    it("is the summary package's yearly max, else its min", () => {
        expect(annualPay(tracker({ listed: pay(150_00) }), true, now)?.amount).toBe(150_00)
        expect(annualPay(tracker({ listed: pay(null, 90_00) }), true, now)?.amount).toBe(90_00)
    })

    it('takes a happened offer over the listing', () => {
        const t = tracker({
            listed: pay(100_00),
            statuses: [step({ eventDate: day(-1), compensation: pay(130_00) })],
        })
        expect(annualPay(t, true, now)?.amount).toBe(130_00)
    })

    it('is null with no pay', () => {
        expect(annualPay(tracker(), true, now)).toBeNull()
    })
})

describe('lastUpdated', () => {
    it("is the newest write across the tracker, listing, its pay and main's date for the steps", () => {
        const listed = pay(1)
        listed.objectUpdated = day(-3)
        const t = tracker({ listed, statuses: [step({ objectCreated: day(-10) })] })
        expect(lastUpdated(t)).toBe(day(-3).getTime())
        t.stepsUpdated = day(-1)
        expect(lastUpdated(t)).toBe(day(-1).getTime())
    })

    it("reads steps only through main's date, since a step carries no edit stamp", () => {
        const t = tracker({ created: day(-5), statuses: [step({ objectCreated: day(-1) })] })
        expect(lastUpdated(t)).toBe(day(-5).getTime())
    })

    it('prefers objectUpdated over objectCreated, and falls back to it', () => {
        const t = tracker({ created: day(-5) })
        expect(lastUpdated(t)).toBe(day(-5).getTime())
        t.jobListing.objectUpdated = day(-2)
        expect(lastUpdated(t)).toBe(day(-2).getTime())
    })
})

describe('isSavedOnly', () => {
    it('is true when every step is of the saved kind, whatever its name', () => {
        const t = tracker({ statuses: [step({ status: 'Wishlist', kind: 'saved' })] })
        expect(isSavedOnly(t)).toBe(true)
    })

    it('is false for a step named Saved with another kind', () => {
        expect(isSavedOnly(tracker({ statuses: [step({ status: 'Saved', kind: null })] }))).toBe(
            false,
        )
    })

    it('is false with any other step, or none', () => {
        const t = tracker({
            statuses: [step({ status: 'Saved', kind: 'saved' }), step({ status: 'Applied' })],
        })
        expect(isSavedOnly(t)).toBe(false)
        expect(isSavedOnly(tracker())).toBe(false)
    })
})

/** Hides exactly these status texts, with the by-kind default off. */
const hiding = (...keys: string[]): StatusFilter => ({
    byKind: false,
    hidden: new Set(keys),
    shown: new Set(),
})

describe('defaultApplicationFilter', () => {
    it('starts hiding by kind, with nothing toggled and a fresh filter each call', () => {
        const a = defaultApplicationFilter()
        expect(a.statuses).toEqual(defaultStatusFilter())
        expect(a.statuses).not.toBe(defaultApplicationFilter().statuses)
        expect(defaultStatusFilter().byKind).toBe(true)
    })
})

describe('toggleStatus', () => {
    it('shows a status the default hid by kind, leaving other kinds to the default', () => {
        const next = toggleStatus(defaultStatusFilter(), 'declined', true)
        expect(isKeyExcluded(next, 'declined', true)).toBe(false)
        expect(isKeyExcluded(next, 'ghosted', true)).toBe(true)
        expect(isKeyExcluded(next, 'applied', false)).toBe(false)
    })

    it('hides a shown status by its text, and a second toggle shows it again', () => {
        const once = toggleStatus(defaultStatusFilter(), 'applied', false)
        expect(isKeyExcluded(once, 'applied', false)).toBe(true)
        expect(isKeyExcluded(toggleStatus(once, 'applied', false), 'applied', false)).toBe(false)
    })

    it('keeps hiding by kind for a status it never saw', () => {
        const next = toggleStatus(defaultStatusFilter(), 'applied', false)
        expect(isStatusExcluded(next, { status: 'No response', kind: 'ghosted' })).toBe(true)
    })

    it('leaves the filter it was given untouched', () => {
        const before = defaultStatusFilter()
        toggleStatus(before, 'applied', false)
        expect(before).toEqual(defaultStatusFilter())
    })

    it('hides nothing by kind after Show all', () => {
        expect(isStatusExcluded(showAllStatuses(), { status: 'Rejected', kind: 'rejected' })).toBe(
            false,
        )
    })
})

describe('filterApplications', () => {
    describe('search', () => {
        const list = [
            tracker({ title: 'Frontend Engineer', company: 'Initech' }),
            tracker({ title: 'Data Engineer', company: 'Globex' }),
            tracker({ title: 'Designer' }),
        ]

        it('needs every term, in the title or company, ignoring case', () => {
            const result = filterApplications(
                list,
                filter({ query: 'ENGINEER  initech' }),
                true,
                now,
            )
            expect(titles(result)).toEqual(['Frontend Engineer'])
        })

        it('keeps everything for a blank query', () => {
            expect(filterApplications(list, filter({ query: '   ' }), true, now)).toHaveLength(3)
        })
    })

    describe('status', () => {
        it('hides by current status, matched by text, ignoring case and spaces', () => {
            const list = [
                tracker({
                    title: 'Rejected',
                    statuses: [step({ status: ' REJECTED', completed: true })],
                }),
                tracker({
                    title: 'Applied',
                    statuses: [step({ status: 'Applied', completed: true })],
                }),
            ]
            const hidden = filter({ statuses: hiding('rejected') })
            expect(titles(filterApplications(list, hidden, true, now))).toEqual(['Applied'])
        })

        it('hides rejected and ghosted kinds by default, whatever their text', () => {
            const at = (title: string, kind: StatusKind | null) =>
                tracker({ title, statuses: [step({ status: title, kind, completed: true })] })
            const list = [
                at('Declined', 'rejected'),
                at('Silence', 'ghosted'),
                at('Withdrawn', 'withdrawn'),
                at('Offer Accepted', 'accepted'),
                at('Rejected', null),
            ]
            expect(titles(filterApplications(list, filter(), true, now))).toEqual([
                'Withdrawn',
                'Offer Accepted',
                'Rejected',
            ])
        })

        it('looks past a hidden status that has not happened yet', () => {
            const t = tracker({
                statuses: [
                    step({ status: 'Applied', position: 'a0', completed: true }),
                    step({
                        status: 'Rejected',
                        kind: 'rejected',
                        position: 'a1',
                        eventDate: day(2),
                    }),
                ],
            })
            expect(filterApplications([t], filter(), true, now)).toEqual([t])
        })

        it('always keeps an application with no current status', () => {
            const t = tracker({ statuses: [step({ status: 'Rejected', eventDate: day(1) })] })
            const all = filter({ statuses: hiding('rejected', 'applied') })
            expect(filterApplications([t], all, true, now)).toEqual([t])
        })

        it('narrows to saved-only applications on top of the status filter', () => {
            const savedStep = () => step({ status: 'Saved', kind: 'saved', completed: true })
            const saved = tracker({ statuses: [savedStep()] })
            const applied = tracker({ statuses: [savedStep(), step({ status: 'Applied' })] })
            expect(
                filterApplications([saved, applied], filter({ savedOnly: true }), true, now),
            ).toEqual([saved])
            const savedHidden = filter({ savedOnly: true, statuses: hiding('saved') })
            expect(filterApplications([saved, applied], savedHidden, true, now)).toEqual([])
        })

        it('narrows to favorites on top of the status filter', () => {
            const starred = { ...tracker(), favorite: true }
            const rejected = {
                ...tracker({
                    statuses: [step({ status: 'Rejected', kind: 'rejected', completed: true })],
                }),
                favorite: true,
            }
            const plain = tracker()
            expect(
                filterApplications(
                    [starred, rejected, plain],
                    filter({ favoritesOnly: true }),
                    true,
                    now,
                ),
            ).toEqual([starred])
        })
    })

    describe('sort', () => {
        it('puts the most recently updated first, oldest first reversed', () => {
            const list = [
                tracker({ title: 'Middle', created: day(-5) }),
                tracker({ title: 'Newest', created: day(-1) }),
                tracker({ title: 'Oldest', created: day(-9) }),
            ]
            expect(titles(filterApplications(list, filter(), true, now))).toEqual([
                'Newest',
                'Middle',
                'Oldest',
            ])
            expect(titles(filterApplications(list, filter({ reversed: true }), true, now))).toEqual(
                ['Oldest', 'Middle', 'Newest'],
            )
        })

        it('puts the highest pay first and no pay last, either way', () => {
            const list = [
                tracker({ title: 'None' }),
                tracker({ title: 'Low', listed: pay(80_00) }),
                tracker({ title: 'High', listed: pay(200_00) }),
            ]
            expect(titles(byPay(list, filter({ sort: 'pay' })))).toEqual(['High', 'Low', 'None'])
            const reversed = filter({ sort: 'pay', reversed: true })
            expect(titles(byPay(list, reversed))).toEqual(['Low', 'High', 'None'])
        })

        it('ranks only pay in the currency, then other currencies, then no pay, either way', () => {
            const list = [
                tracker({ title: 'None' }),
                tracker({ title: 'Yen', listed: pay(10_000_000_00, null, 'JPY') }),
                tracker({ title: 'Low', listed: pay(80_00) }),
                tracker({ title: 'Unnamed', listed: pay(500_00, null, null) }),
                tracker({ title: 'High', listed: pay(200_00) }),
            ]
            expect(titles(byPay(list, filter({ sort: 'pay' })))).toEqual([
                'High',
                'Low',
                'Yen',
                'Unnamed',
                'None',
            ])
            expect(titles(byPay(list, filter({ sort: 'pay', reversed: true })))).toEqual([
                'Low',
                'High',
                'Yen',
                'Unnamed',
                'None',
            ])
        })

        it('puts the soonest event first and none last, either way', () => {
            const list = [
                tracker({ title: 'Past only', statuses: [step({ eventDate: day(-2) })] }),
                tracker({ title: 'Next week', statuses: [step({ eventDate: day(7) })] }),
                tracker({ title: 'Today', statuses: [step({ eventDate: day(0, 8) })] }),
            ]
            expect(
                titles(filterApplications(list, filter({ sort: 'upcoming' }), true, now)),
            ).toEqual(['Today', 'Next week', 'Past only'])
            const reversed = filter({ sort: 'upcoming', reversed: true })
            expect(titles(filterApplications(list, reversed, true, now))).toEqual([
                'Next week',
                'Today',
                'Past only',
            ])
        })

        it('puts the highest pros/cons score first and unscored last, either way', () => {
            const scored = (title: string, entries: { side: 'pro' | 'con'; weight: number }[]) =>
                ({ title, entries }) as const
            const rows = [
                scored('Unscored', []),
                scored('Even', [
                    { side: 'pro', weight: 2 },
                    { side: 'con', weight: 2 },
                ]),
                scored('Good', [{ side: 'pro', weight: 4 }]),
                scored('Bad', [{ side: 'con', weight: 3 }]),
            ]
            const list = rows.map((r) => tracker({ title: r.title }))
            const entriesOf = (t: ApplicationTracker) =>
                rows.find((r) => r.title === t.jobListing.jobTitle)!.entries
            const sorted = (reversed: boolean) =>
                titles(
                    filterApplications(
                        list,
                        filter({ sort: 'prosCons', reversed }),
                        true,
                        now,
                        entriesOf,
                    ),
                )
            expect(sorted(false)).toEqual(['Good', 'Even', 'Bad', 'Unscored'])
            expect(sorted(true)).toEqual(['Bad', 'Even', 'Good', 'Unscored'])
        })

        it("scores the tracker's own pros and cons when no rules are supplied", () => {
            const item = (side: 'pro' | 'con', weight: number) => ({
                id: crypto.randomUUID(),
                objectCreated: LONG_AGO,
                objectUpdated: null,
                objectDeleted: null,
                side,
                title: side,
                notes: null,
                weight,
            })
            const list = [
                { ...tracker({ title: 'Con' }), prosCons: [item('con', 1)] },
                { ...tracker({ title: 'Pro' }), prosCons: [item('pro', 5)] },
            ]
            expect(
                titles(filterApplications(list, filter({ sort: 'prosCons' }), true, now)),
            ).toEqual(['Pro', 'Con'])
        })

        it('keeps the given order for ties', () => {
            const list = ['A', 'B', 'C'].map((title) => tracker({ title }))
            expect(titles(filterApplications(list, filter({ sort: 'pay' }), true, now))).toEqual([
                'A',
                'B',
                'C',
            ])
        })
    })

    it('does not reorder the array it is given', () => {
        const list = [
            tracker({ title: 'A', created: day(-9) }),
            tracker({ title: 'B', created: day(-1) }),
        ]
        filterApplications(list, filter(), true, now)
        expect(titles(list)).toEqual(['A', 'B'])
    })
})

describe('sortTitle', () => {
    it.each([
        [
            'updated',
            'Newest update first. Click for oldest first.',
            'Oldest update first. Click for newest first.',
        ],
        [
            'pay',
            'Highest pay first. Click for lowest first.',
            'Lowest pay first. Click for highest first.',
        ],
        [
            'upcoming',
            'Soonest step first. Click for latest first.',
            'Latest step first. Click for soonest first.',
        ],
        [
            'prosCons',
            'Highest pros/cons score first. Click for lowest first.',
            'Lowest pros/cons score first. Click for highest first.',
        ],
    ] as const)('active %s says its order and what a click does', (sort, forward, reversed) => {
        expect(sortTitle(sort, true, false)).toBe(forward)
        expect(sortTitle(sort, true, true)).toBe(reversed)
    })

    it('inactive sorts name the direction they start in, whatever the active one is', () => {
        expect(sortTitle('pay', false, false)).toBe('Highest pay first')
        expect(sortTitle('pay', false, true)).toBe('Highest pay first')
        expect(sortTitle('upcoming', false, true)).toBe('Soonest step first')
    })

    it('sortDirection follows reversed', () => {
        expect(sortDirection('updated', false)).toBe('newest first')
        expect(sortDirection('updated', true)).toBe('oldest first')
    })
})

const option = (status: string, kind: StatusKind | null) => ({
    status,
    kind,
    icon: null,
    color: null,
})
const OPTIONS = [
    option('Saved', 'saved'),
    option('Applied', 'applied'),
    option('Followed up', 'followUp'),
    option('Rejected', 'rejected'),
]
const at = (title: string, status: string, kind: StatusKind | null) =>
    tracker({ title, statuses: [step({ status, kind, completed: true })] })

// covers APPS-HDR-9
describe('currentStatusOptions', () => {
    const names = (trackers: ApplicationTracker[]) =>
        currentStatusOptions(OPTIONS, trackers, true, now).map((o) => o.status)

    it('lists the options in their order, without the ones no application can sit at', () => {
        expect(names([])).toEqual(['Saved', 'Applied', 'Rejected'])
    })

    it('adds a status an application sits at that is no longer an option, once', () => {
        const list = [at('A', 'Coffee chat', null), at('B', 'coffee chat ', null)]
        expect(names(list)).toEqual(['Saved', 'Applied', 'Rejected', 'Coffee chat'])
    })

    it("carries the kind a card dropped there is given: the option's, else the step's", () => {
        const kinds = Object.fromEntries(
            currentStatusOptions(OPTIONS, [at('A', 'Phone screen', 'interview')], true, now).map(
                (o) => [o.key, o.kind],
            ),
        )
        expect(kinds).toMatchObject({ applied: 'applied', 'phone screen': 'interview' })
    })

    it('reads ended from the applications at a status, before the option', () => {
        const ended = (trackers: ApplicationTracker[]) =>
            Object.fromEntries(
                currentStatusOptions(OPTIONS, trackers, true, now).map((o) => [o.key, o.ended]),
            )
        expect(ended([])).toEqual({ saved: false, applied: false, rejected: true })
        expect(
            ended([at('A', 'Applied', 'rejected'), at('B', 'Applied', 'applied')]),
        ).toMatchObject({ applied: true })
        expect(ended([at('A', 'Rejected', null)])).toMatchObject({ rejected: false })
    })
})

// covers APPS-BOARD-2, APPS-BOARD-3
describe('boardColumns', () => {
    const board = (trackers: ApplicationTracker[], statuses = defaultStatusFilter()) =>
        boardColumns(
            currentStatusOptions(OPTIONS, trackers, true, now),
            filterApplications(trackers, filter({ statuses }), true, now),
            statuses,
            true,
            now,
        ).map((c) => [c.status?.status ?? null, titles(c.trackers)])

    it('has a column for every status the filter shows, empty ones too', () => {
        expect(board([at('A', 'Applied', 'applied')])).toEqual([
            ['Saved', []],
            ['Applied', ['A']],
        ])
    })

    it('shows a hidden status once its box is ticked', () => {
        const list = [at('A', 'Rejected', 'rejected')]
        expect(board(list).map(([name]) => name)).toEqual(['Saved', 'Applied'])
        expect(board(list, showAllStatuses())).toContainEqual(['Rejected', ['A']])
    })

    it('keeps the column of a hidden status while a shown application sits at it', () => {
        // The box is unticked for the rejected one; the other is at that text with a kind the filter shows.
        const list = [at('Hidden', 'Declined', 'rejected'), at('Shown', 'Declined', null)]
        expect(board(list)).toContainEqual(['Declined', ['Shown']])
    })

    it('leads with the applications that have no status, only when there are some', () => {
        const columns = board([tracker({ title: 'New' }), at('A', 'Saved', 'saved')])
        expect(columns[0]).toEqual([null, ['New']])
        expect(columns[1]).toEqual(['Saved', ['A']])
    })

    it('keeps the order the applications were given in within a column', () => {
        const applied = (title: string, created: Date) =>
            tracker({ title, created, statuses: [step({ status: 'Applied', completed: true })] })
        const list = [applied('Older', day(-3)), applied('Newer', day(-1))]
        expect(board(list)).toContainEqual(['Applied', ['Newer', 'Older']])
    })
})

describe('telling a recompute that changed nothing', () => {
    const a = at('A', 'Applied', 'applied')
    const b = at('B', 'Applied', 'applied')
    const columns = (trackers: ApplicationTracker[]) =>
        boardColumns(
            currentStatusOptions(OPTIONS, trackers, true, now),
            trackers,
            defaultStatusFilter(),
            true,
            now,
        )

    it('reads two lists as the same only with the same applications in the same order', () => {
        expect(sameTrackers([a, b], [a, b])).toBe(true)
        expect(sameTrackers([a, b], [b, a])).toBe(false)
        expect(sameTrackers([a, b], [a])).toBe(false)
        // A changed application is a new object in the store, so a copy is a change.
        expect(sameTrackers([a], [{ ...a }])).toBe(false)
    })

    it('reads columns built again from the same applications as the same board', () => {
        expect(sameColumns(columns([a, b]), columns([a, b]))).toBe(true)
    })

    it('reads a moved card, a reordered column or a restyled status as a change', () => {
        const board = columns([a, b])
        expect(sameColumns(board, columns([b, a]))).toBe(false)
        expect(sameColumns(board, columns([a, at('B', 'Saved', 'saved')]))).toBe(false)
        expect(sameColumns(board, columns([a]))).toBe(false)
        const recolored = board.map((c) => ({
            ...c,
            status: c.status && { ...c.status, color: '#123456' },
        }))
        expect(sameColumns(board, recolored)).toBe(false)
    })
})

// covers APPS-BOARD-19
describe("the board's column order", () => {
    const keyed = (...keys: string[]) => keys.map((key) => ({ key }))
    const ordered = (keys: string[], order: string[]) =>
        orderStatuses(keyed(...keys), order).map((s) => s.key)

    it("is the checklist's until a column is moved", () => {
        expect(ordered(['saved', 'applied', 'offer'], [])).toEqual(['saved', 'applied', 'offer'])
    })

    it('follows the saved order, ignoring keys that are no longer statuses', () => {
        expect(
            ordered(['saved', 'applied', 'offer'], ['offer', 'gone', 'saved', 'applied']),
        ).toEqual(['offer', 'saved', 'applied'])
    })

    it('keeps a status added since after the one it follows in the checklist', () => {
        const keys = ['saved', 'applied', 'screen', 'offer']
        expect(ordered(keys, ['offer', 'applied', 'saved'])).toEqual([
            'offer',
            'applied',
            'screen',
            'saved',
        ])
        expect(ordered(['new', 'saved'], ['saved'])).toEqual(['new', 'saved'])
    })

    it('moves a key to either side of another, and leaves the list it was given alone', () => {
        const keys = ['a', 'b', 'c', 'd']
        expect(moveKey(keys, 'a', 'c', true)).toEqual(['b', 'c', 'a', 'd'])
        expect(moveKey(keys, 'd', 'b', false)).toEqual(['a', 'd', 'b', 'c'])
        expect(moveKey(keys, 'a', 'a', true)).toEqual(keys)
        expect(moveKey(keys, 'x', 'a', true)).toEqual(keys)
        expect(keys).toEqual(['a', 'b', 'c', 'd'])
    })
})
