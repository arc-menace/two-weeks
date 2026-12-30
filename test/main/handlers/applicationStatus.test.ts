// Timeline steps (applicationTrackerStatus) and the presets they are picked
// from (applicationStatusOption). Both validate icon and color the same way.
import { sql } from 'drizzle-orm'
import { afterEach, describe, expect, it } from 'vitest'
import {
    AddLaterDefaultStatuses,
    CreateApplicationStatusOption,
    DeleteApplicationStatusOption,
    GetAllApplicationStatusOptions,
    GetApplicationStatusOption,
    ResetApplicationStatusOptions,
    SwapApplicationStatusOptions,
    UpdateApplicationStatusOption,
} from '../../../src/main/handlers/applicationStatusOptionHandler'
import {
    CreateApplicationTrackerStatus,
    DeleteApplicationTrackerStatusesAfter,
    GetApplicationTrackerStatus,
    GetApplicationTrackerStatusesForTracker,
    SetApplicationTrackerStatusesCompleted,
    MoveApplicationTrackerStatus,
    RestoreApplicationTrackerStatusesAfter,
    SaveApplicationTrackerStatusWithPay,
    UpdateApplicationTrackerStatus,
} from '../../../src/main/handlers/applicationTrackerStatusHandler'
import { AppError } from '../../../src/main/handlers/shared'
import { initTelemetry } from '../../../src/main/telemetry/telemetry'
import type { NewApplicationTrackerStatus } from '../../../src/models'
import { recordUsage } from '../helpers/usage'
import {
    compareStatuses,
    DEFAULT_STATUS_OPTIONS,
    type StatusKind,
    statusUpdateOf,
} from '../../../src/shared/applicationStatus'
import { setLanguage } from '../../../src/i18n'
import '../../../src/i18n/translations'
import { createSingletonRows } from '../../../src/main/handlers/userHandler'
import { firstKeys, isOrderKey, keyBetween } from '../../../src/shared/orderKey'
import * as schema from '../../../src/db/schema'
import { setupTestDb, writableDb } from '../helpers/db'
import {
    isoDaysFromNow,
    makeApplicationStatusOption,
    makeApplicationTracker,
    makeApplicationTrackerStatus,
    makeUser,
    rawRow,
} from '../helpers/factories'

setupTestDb()

const INVALID = [
    ['blank status text', { status: '   ' }],
    ['an icon that could be a path', { icon: '../secrets' }],
    ['an uppercase icon', { icon: 'Check' }],
    ['a named color', { color: 'red' }],
    ['a short hex color', { color: '#fff' }],
    ['a color carrying css', { color: '#000000; background: url(x)' }],
    ['an unknown kind', { kind: 'hired' as StatusKind }],
] as const

/** What only a step has: its time, duration and location. */
const INVALID_STEP = [
    ...INVALID,
    ['a time without a date', { eventDate: null, eventHasTime: true, durationMinutes: null }],
    ['an unknown contact method', { contactMethod: 'fax' as never }],
    ['eventHasTime that is not a boolean', { eventHasTime: 'yes' as unknown as boolean }],
    [
        'a duration without a time',
        { eventDate: new Date(2026, 4, 1), eventHasTime: false, durationMinutes: 30 },
    ],
    [
        'a zero duration',
        { eventDate: new Date(2026, 4, 1), eventHasTime: true, durationMinutes: 0 },
    ],
    [
        'a fractional duration',
        { eventDate: new Date(2026, 4, 1), eventHasTime: true, durationMinutes: 30.5 },
    ],
    [
        'a duration over a day',
        { eventDate: new Date(2026, 4, 1), eventHasTime: true, durationMinutes: 24 * 60 + 1 },
    ],
    ['a location that is not text', { location: 42 as unknown as string }],
] as const

describe('CreateApplicationTrackerStatus', () => {
    async function newStatus(overrides: object = {}) {
        return {
            applicationTrackerId: (await makeApplicationTracker()).id,
            status: 'Interview',
            title: null,
            eventDate: new Date('2026-10-20T15:00:00.000Z'),
            eventHasTime: false,
            durationMinutes: null,
            location: null,
            contactMethod: null,
            completed: null,
            icon: 'user-tie',
            color: '#3b82f6',
            kind: 'interview' as const,
            compensationId: null,
            ...overrides,
        }
    }

    it('trims the text and round-trips the rest', async () => {
        const input = await newStatus({ status: '  Interview  ' })
        const status = await GetApplicationTrackerStatus(
            await CreateApplicationTrackerStatus(input),
        )
        expect(status).toMatchObject({
            status: 'Interview',
            eventDate: input.eventDate,
            completed: null,
            icon: 'user-tie',
            color: '#3b82f6',
        })
    })

    it('round-trips a time, duration and trimmed location', async () => {
        const input = await newStatus({
            eventHasTime: true,
            durationMinutes: 90,
            location: '  https://meet.example/abc ',
        })
        const status = await GetApplicationTrackerStatus(
            await CreateApplicationTrackerStatus(input),
        )
        expect(status).toMatchObject({
            eventDate: input.eventDate,
            eventHasTime: true,
            durationMinutes: 90,
            location: 'https://meet.example/abc',
        })
    })

    it('round-trips how contact was made (sc-500)', async () => {
        const id = await CreateApplicationTrackerStatus(
            await newStatus({ contactMethod: 'inPerson' }),
        )
        expect((await GetApplicationTrackerStatus(id))?.contactMethod).toBe('inPerson')
    })

    it('stores a blank location as null and defaults to all-day', async () => {
        const id = await CreateApplicationTrackerStatus(await newStatus({ location: '   ' }))
        expect(await GetApplicationTrackerStatus(id)).toMatchObject({
            eventHasTime: false,
            durationMinutes: null,
            location: null,
        })
    })

    it('trims the title and stores a blank one as null', async () => {
        const named = await CreateApplicationTrackerStatus(
            await newStatus({ title: '  Panel with the CTO ' }),
        )
        const blank = await CreateApplicationTrackerStatus(await newStatus({ title: '   ' }))
        expect((await GetApplicationTrackerStatus(named))?.title).toBe('Panel with the CTO')
        expect((await GetApplicationTrackerStatus(blank))?.title).toBeNull()
    })

    it('stamps when the date was set', async () => {
        const before = Date.now()
        const id = await CreateApplicationTrackerStatus(await newStatus())
        const setAt = (await GetApplicationTrackerStatus(id))?.eventDateSetAt
        expect(setAt?.getTime()).toBeGreaterThanOrEqual(before)
    })

    it.each([true, false, null])('stores completed = %s as given', async (completed) => {
        const id = await CreateApplicationTrackerStatus(await newStatus({ completed }))
        expect((await GetApplicationTrackerStatus(id))?.completed).toBe(completed)
    })

    it.each(INVALID_STEP)('refuses %s', async (_label, bad) => {
        await expect(CreateApplicationTrackerStatus(await newStatus(bad))).rejects.toThrow(AppError)
    })

    it('refuses a deleted tracker', async () => {
        const dead = await makeApplicationTracker({ objectDeleted: isoDaysFromNow(-1) })
        await expect(
            CreateApplicationTrackerStatus(await newStatus({ applicationTrackerId: dead.id })),
        ).rejects.toThrow(AppError)
    })
})

describe('UpdateApplicationTrackerStatus', () => {
    it.each(INVALID_STEP)('refuses %s', async (_label, bad) => {
        const row = await makeApplicationTrackerStatus()
        const status = await GetApplicationTrackerStatus(row.id)
        await expect(
            UpdateApplicationTrackerStatus({ ...statusUpdateOf(status!), ...bad }),
        ).rejects.toThrow(AppError)
    })

    it('sets and clears the title', async () => {
        const row = await makeApplicationTrackerStatus()
        const status = await GetApplicationTrackerStatus(row.id)
        const named = await UpdateApplicationTrackerStatus({
            ...statusUpdateOf(status!),
            title: 'Phone screen',
        })
        expect(named.title).toBe('Phone screen')
        const cleared = await UpdateApplicationTrackerStatus({
            ...statusUpdateOf(named),
            title: '',
        })
        expect(cleared.title).toBeNull()
    })

    it('sets and clears how contact was made (sc-500)', async () => {
        const row = await makeApplicationTrackerStatus()
        const status = await GetApplicationTrackerStatus(row.id)
        const phoned = await UpdateApplicationTrackerStatus({
            ...statusUpdateOf(status!),
            contactMethod: 'phone',
        })
        expect(phoned.contactMethod).toBe('phone')
        const cleared = await UpdateApplicationTrackerStatus({
            ...statusUpdateOf(phoned),
            contactMethod: null,
        })
        expect(cleared.contactMethod).toBeNull()
    })

    it('can clear the date, icon and color', async () => {
        const row = await makeApplicationTrackerStatus({
            eventDate: isoDaysFromNow(1),
            icon: 'phone',
            color: '#3b82f6',
        })
        const status = await GetApplicationTrackerStatus(row.id)
        const updated = await UpdateApplicationTrackerStatus({
            ...statusUpdateOf(status!),
            eventDate: null,
            icon: null,
            color: null,
        })
        expect(updated).toMatchObject({ eventDate: null, icon: null, color: null })
    })

    // An untimed step lasts its day only when dated ahead (TL-3), so the stamp follows the day.
    describe('eventDateSetAt', () => {
        const LONG_AGO = '2026-01-01T12:00:00.000Z'

        async function stepOn(eventDate: Date | null) {
            const row = await makeApplicationTrackerStatus({
                eventDate: eventDate?.toISOString() ?? null,
                eventDateSetAt: LONG_AGO,
            })
            return (await GetApplicationTrackerStatus(row.id))!
        }

        it('restamps when the date moves to another day', async () => {
            const step = await stepOn(new Date(2026, 4, 1))
            const before = Date.now()
            const moved = await UpdateApplicationTrackerStatus({
                ...statusUpdateOf(step),
                eventDate: new Date(2026, 4, 2),
            })
            expect(moved.eventDateSetAt?.getTime()).toBeGreaterThanOrEqual(before)
        })

        it('restamps when an undated step gets a date', async () => {
            const step = await stepOn(null)
            const before = Date.now()
            const dated = await UpdateApplicationTrackerStatus({
                ...statusUpdateOf(step),
                eventDate: new Date(2026, 4, 2),
            })
            expect(dated.eventDateSetAt?.getTime()).toBeGreaterThanOrEqual(before)
        })

        it('keeps the stamp for a time change on the same day or other edits', async () => {
            const step = await stepOn(new Date(2026, 4, 1))
            const retimed = await UpdateApplicationTrackerStatus({
                ...statusUpdateOf(step),
                eventDate: new Date(2026, 4, 1, 14),
                eventHasTime: true,
            })
            const renamed = await UpdateApplicationTrackerStatus({
                ...statusUpdateOf(retimed),
                title: 'Panel',
            })
            expect(renamed.eventDateSetAt?.toISOString()).toBe(LONG_AGO)
        })
    })
})

describe('SetApplicationTrackerStatusesCompleted', () => {
    it('marks every status given and returns them', async () => {
        const a = await makeApplicationTrackerStatus({ completed: false })
        const b = await makeApplicationTrackerStatus({ completed: null })
        const updated = await SetApplicationTrackerStatusesCompleted([a.id, b.id], true)
        expect(updated.map((s) => [s.id, s.completed])).toEqual([
            [a.id, true],
            [b.id, true],
        ])
    })

    it('marks every status given not happened with completed false', async () => {
        const a = await makeApplicationTrackerStatus({ completed: true })
        const b = await makeApplicationTrackerStatus({ completed: null })
        const updated = await SetApplicationTrackerStatusesCompleted([a.id, b.id], false)
        expect(updated.map((s) => [s.id, s.completed])).toEqual([
            [a.id, false],
            [b.id, false],
        ])
    })

    it('marks none when one is missing', async () => {
        const live = await makeApplicationTrackerStatus({ completed: false })
        const gone = await makeApplicationTrackerStatus({
            completed: false,
            objectDeleted: isoDaysFromNow(-1),
        })
        await expect(
            SetApplicationTrackerStatusesCompleted([live.id, gone.id], true),
        ).rejects.toThrow(AppError)
        expect((await GetApplicationTrackerStatus(live.id))?.completed).toBe(false)
    })
})

// covers APPS-BOARD-18
describe('taking a timeline back to a step', () => {
    /** Steps A to D in order, by id. */
    async function timeline() {
        const { id: applicationTrackerId } = await makeApplicationTracker()
        const ids: string[] = []
        for (const [i, position] of firstKeys(4).entries()) {
            const step = await makeApplicationTrackerStatus({
                applicationTrackerId,
                status: 'ABCD'[i],
                position,
            })
            ids.push(step.id)
        }
        const order = async () =>
            (await GetApplicationTrackerStatusesForTracker(applicationTrackerId))
                .sort(compareStatuses)
                .map((s) => s.status)
                .join('')
        return { applicationTrackerId, ids, order }
    }

    /** Runs `act` while any write to the step `id` fails, as a full disk would partway through. */
    async function failingAt(id: string, act: () => Promise<unknown>) {
        const db = writableDb()
        await db.run(
            sql.raw(`create trigger fail_step before update on applicationTrackerStatus_table
                when new.id = '${id}' begin select raise(abort, 'no room'); end`),
        )
        try {
            await expect(act()).rejects.toThrow()
        } finally {
            await db.run(sql.raw('drop trigger fail_step'))
        }
    }

    it('deletes every step after it and restores them in their places', async () => {
        const { ids, order } = await timeline()
        const [, b, c, d] = ids as [string, string, string, string]
        // Whatever order they are named in, they come back in the timeline's.
        expect(await DeleteApplicationTrackerStatusesAfter(b, [d, c])).toEqual([c, d])
        expect(await order()).toBe('AB')

        expect(await RestoreApplicationTrackerStatusesAfter(b, [c, d])).toBe(true)
        expect(await order()).toBe('ABCD')
    })

    it('deletes nothing when a step was added since the user was asked', async () => {
        const { applicationTrackerId, ids, order } = await timeline()
        await makeApplicationTrackerStatus({ applicationTrackerId, status: 'E', position: 'b' })
        await expect(DeleteApplicationTrackerStatusesAfter(ids[1]!, ids.slice(2))).rejects.toThrow(
            "This application's timeline has changed",
        )
        expect(await order()).toBe('ABCDE')
    })

    it('deletes nothing when one of the steps, or the one to go back to, is gone', async () => {
        const { ids, order } = await timeline()
        const [a, b, c, d] = ids as [string, string, string, string]
        await DeleteApplicationTrackerStatusesAfter(c, [d])
        await expect(DeleteApplicationTrackerStatusesAfter(b, [c, d])).rejects.toThrow(AppError)
        await expect(DeleteApplicationTrackerStatusesAfter(d, [])).rejects.toThrow(
            "This application's timeline has changed",
        )
        await expect(DeleteApplicationTrackerStatusesAfter(a, [b])).rejects.toThrow(AppError)
        expect(await order()).toBe('ABC')
    })

    it('deletes all or none, and restores all or none', async () => {
        const { ids, order } = await timeline()
        const [, b, c, d] = ids as [string, string, string, string]
        await failingAt(d, () => DeleteApplicationTrackerStatusesAfter(b, [c, d]))
        expect(await order()).toBe('ABCD')

        await DeleteApplicationTrackerStatusesAfter(b, [c, d])
        await failingAt(d, () => RestoreApplicationTrackerStatusesAfter(b, [c, d]))
        expect(await order()).toBe('AB')
    })

    it('restores none when one of them is back already', async () => {
        const { ids, order } = await timeline()
        const [, b, c, d] = ids as [string, string, string, string]
        await DeleteApplicationTrackerStatusesAfter(b, [c, d])
        await RestoreApplicationTrackerStatusesAfter(b, [d])
        expect(await RestoreApplicationTrackerStatusesAfter(b, [c, d])).toBe(false)
        expect(await order()).toBe('ABD')
    })
})

describe('step usage events', () => {
    afterEach(() => initTelemetry({ crash: null, usage: null }))

    const step = async (overrides: Partial<NewApplicationTrackerStatus> = {}) =>
        CreateApplicationTrackerStatus({
            applicationTrackerId: (await makeApplicationTracker()).id,
            status: 'Interview',
            title: null,
            eventDate: null,
            eventHasTime: false,
            durationMinutes: null,
            location: null,
            contactMethod: null,
            completed: null,
            icon: null,
            color: null,
            kind: 'interview',
            compensationId: null,
            ...overrides,
        })

    it('reports a step the user adds by its kind, and one of no kind as other', async () => {
        const usage = recordUsage()
        await step()
        await step({ status: 'Coffee chat', kind: null })
        expect(usage.named('step added')).toEqual([
            { kind: 'interview', source: 'user', origin: 'app' },
            { kind: 'other', source: 'user', origin: 'app' },
        ])
    })

    it.each([
        ['not yet chosen', null],
        ['not happened', false],
    ])('reports completing a step that was %s', async (_label, completed) => {
        const usage = recordUsage()
        const row = await makeApplicationTrackerStatus({ kind: 'interview', completed })
        const status = (await GetApplicationTrackerStatus(row.id))!
        await UpdateApplicationTrackerStatus({ ...statusUpdateOf(status), completed: true })
        expect(usage.named('step completed')).toEqual([{ kind: 'interview', origin: 'app' }])
    })

    it('reports no completion for a step already done, or one marked not happened', async () => {
        const usage = recordUsage()
        const done = await GetApplicationTrackerStatus(
            (await makeApplicationTrackerStatus({ completed: true })).id,
        )
        await UpdateApplicationTrackerStatus({ ...statusUpdateOf(done!), title: 'Renamed' })
        await UpdateApplicationTrackerStatus({ ...statusUpdateOf(done!), completed: false })
        expect(usage.named('step completed')).toEqual([])
    })

    const pay = {
        currency: 'USD',
        hoursPerWeek: null,
        notes: null,
        annualOverrideMin: null,
        annualOverrideMax: null,
        items: [],
    }

    it('reports pay attached to a step that had none, by its kind', async () => {
        const usage = recordUsage()
        const row = await makeApplicationTrackerStatus({ status: 'Counter', kind: 'counter' })
        const status = (await GetApplicationTrackerStatus(row.id))!
        await SaveApplicationTrackerStatusWithPay(statusUpdateOf(status), pay)
        expect(usage.named('step pay attached')).toEqual([{ kind: 'counter', origin: 'app' }])
    })

    it("reports no attach for editing a step's pay or removing it", async () => {
        const row = await makeApplicationTrackerStatus({ status: 'Offer', kind: 'offer' })
        const status = (await GetApplicationTrackerStatus(row.id))!
        await SaveApplicationTrackerStatusWithPay(statusUpdateOf(status), pay)
        const usage = recordUsage()
        await SaveApplicationTrackerStatusWithPay(statusUpdateOf(status), { ...pay, notes: 'x' })
        await SaveApplicationTrackerStatusWithPay(statusUpdateOf(status), null)
        expect(usage.named('step pay attached')).toEqual([])
    })
})

describe('GetApplicationTrackerStatusesForTracker', () => {
    it("returns only that tracker's live statuses", async () => {
        const tracker = await makeApplicationTracker()
        const kept = await makeApplicationTrackerStatus({ applicationTrackerId: tracker.id })
        await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            objectDeleted: isoDaysFromNow(-1),
        })
        await makeApplicationTrackerStatus()

        const statuses = await GetApplicationTrackerStatusesForTracker(tracker.id)
        expect(statuses.map((s) => s.id)).toEqual([kept.id])
    })
})

describe('timeline order', () => {
    const may = (day: number) => new Date(2026, 4, day)
    const daysFromNow = (days: number) => new Date(Date.now() + days * 86_400_000)

    async function timeline() {
        const trackerId = (await makeApplicationTracker()).id
        const add = (status: string, eventDate: Date | null) =>
            CreateApplicationTrackerStatus({
                applicationTrackerId: trackerId,
                status,
                title: null,
                eventDate,
                eventHasTime: false,
                durationMinutes: null,
                location: null,
                contactMethod: null,
                completed: null,
                icon: null,
                color: null,
                kind: null,
                compensationId: null,
            })
        const order = async () =>
            (await GetApplicationTrackerStatusesForTracker(trackerId))
                .sort(compareStatuses)
                .map((s) => s.status)
        const get = async (status: string) =>
            (await GetApplicationTrackerStatusesForTracker(trackerId)).find(
                (s) => s.status === status,
            )!
        return { add, order, get, trackerId }
    }

    it('places a new step by its date, after others on the same day', async () => {
        const { add, order } = await timeline()
        await add('Late', may(9))
        await add('Early', may(1))
        await add('Same day', may(1))
        expect(await order()).toEqual(['Early', 'Same day', 'Late'])
    })

    it('places a new undated step last, even after a future-dated one', async () => {
        const { add, order } = await timeline()
        await add('Future', daysFromNow(5))
        await add('Past', daysFromNow(-5))
        await add('Undated', null)
        expect(await order()).toEqual(['Past', 'Future', 'Undated'])
    })

    it('places a new undated step after a past-dated one', async () => {
        const { add, order } = await timeline()
        await add('Past', daysFromNow(-5))
        await add('Undated', null)
        expect(await order()).toEqual(['Past', 'Undated'])
    })

    it('places a new undated step on an empty timeline', async () => {
        const { add, order } = await timeline()
        await add('Undated', null)
        expect(await order()).toEqual(['Undated'])
    })

    it('moves a step to its new date on update, and keeps its place when the date is cleared', async () => {
        const { add, order, get } = await timeline()
        await add('A', may(1))
        await add('B', may(5))
        await add('C', may(9))
        await UpdateApplicationTrackerStatus({
            ...statusUpdateOf(await get('A')),
            eventDate: may(7),
        })
        expect(await order()).toEqual(['B', 'A', 'C'])
        await UpdateApplicationTrackerStatus({ ...statusUpdateOf(await get('A')), eventDate: null })
        expect(await order()).toEqual(['B', 'A', 'C'])
    })

    it('ignores position in an update payload', async () => {
        const { add, order, get } = await timeline()
        await add('A', may(1))
        await add('B', may(5))
        const payload = { ...statusUpdateOf(await get('A')), position: 99 }
        await UpdateApplicationTrackerStatus(payload)
        expect(await order()).toEqual(['A', 'B'])
    })

    it('moves a step before another or to the end', async () => {
        const { add, order, get } = await timeline()
        await add('A', null)
        await add('B', null)
        await add('C', null)
        await MoveApplicationTrackerStatus((await get('C')).id, (await get('A')).id, false)
        expect(await order()).toEqual(['C', 'A', 'B'])
        await MoveApplicationTrackerStatus((await get('C')).id, null, false)
        expect(await order()).toEqual(['A', 'B', 'C'])
    })

    it('reorders steps on the same day without touching their dates', async () => {
        const { add, order, get } = await timeline()
        await add('A', may(1))
        await add('B', may(1))
        const moved = await MoveApplicationTrackerStatus(
            (await get('B')).id,
            (await get('A')).id,
            false,
        )
        expect(await order()).toEqual(['B', 'A'])
        expect(moved.eventDate).toEqual(may(1))
    })

    it('refuses to move a dated step out of date order unless told to clear its date', async () => {
        const { add, order, get } = await timeline()
        await add('A', may(1))
        await add('B', may(5))
        const b = await get('B')
        const a = await get('A')
        await expect(MoveApplicationTrackerStatus(b.id, a.id, false)).rejects.toThrow(AppError)
        expect(await order()).toEqual(['A', 'B'])

        const moved = await MoveApplicationTrackerStatus(b.id, a.id, true)
        expect(await order()).toEqual(['B', 'A'])
        expect(moved.eventDate).toBeNull()
    })

    it('clearing the date on a move also clears its time and duration', async () => {
        const { add, get } = await timeline()
        await add('A', may(1))
        await add('B', may(5))
        const b = await UpdateApplicationTrackerStatus({
            ...statusUpdateOf(await get('B')),
            eventHasTime: true,
            durationMinutes: 30,
        })
        const moved = await MoveApplicationTrackerStatus(b.id, (await get('A')).id, true)
        expect(moved).toMatchObject({ eventDate: null, eventHasTime: false, durationMinutes: null })
    })

    it('refuses a step from another timeline as the drop target', async () => {
        const { add, get } = await timeline()
        await add('A', null)
        const elsewhere = await makeApplicationTrackerStatus()
        await expect(
            MoveApplicationTrackerStatus((await get('A')).id, elsewhere.id, false),
        ).rejects.toThrow(AppError)
    })

    it('a move rewrites only the moved step', async () => {
        const { add, get, trackerId } = await timeline()
        for (const name of ['A', 'B', 'C', 'D']) await add(name, null)
        const before = await GetApplicationTrackerStatusesForTracker(trackerId)
        const d = await get('D')
        await MoveApplicationTrackerStatus(d.id, (await get('B')).id, false)
        const after = await GetApplicationTrackerStatusesForTracker(trackerId)
        const changed = after.filter(
            (s) => s.position !== before.find((b) => b.id === s.id)!.position,
        )
        expect(changed.map((s) => s.status)).toEqual(['D'])
    })

    it('a move that leaves a step where it is writes nothing', async () => {
        const { add, get } = await timeline()
        await add('A', null)
        await add('B', null)
        const a = await get('A')
        const moved = await MoveApplicationTrackerStatus(a.id, (await get('B')).id, false)
        expect(moved.position).toBe(a.position)
    })

    it('any sequence of moves keeps the keys strictly increasing in timeline order', async () => {
        const { add, get, trackerId } = await timeline()
        const names = ['A', 'B', 'C', 'D', 'E', 'F']
        for (const name of names) await add(name, null)
        const ids = new Map<string, string>()
        for (const name of names) ids.set(name, (await get(name)).id)
        // Seeded, so a failure replays.
        let seed = 331
        const random = (n: number) => {
            seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648
            return seed % n
        }
        const expected = [...names]
        for (let move = 0; move < 40; move++) {
            const name = expected[random(expected.length)]!
            const rest = expected.filter((n) => n !== name)
            const slot = random(rest.length + 1)
            const beforeName = rest[slot] ?? null
            await MoveApplicationTrackerStatus(
                ids.get(name)!,
                beforeName && ids.get(beforeName)!,
                false,
            )
            rest.splice(slot, 0, name)
            expected.splice(0, expected.length, ...rest)

            const steps = (await GetApplicationTrackerStatusesForTracker(trackerId)).sort(
                compareStatuses,
            )
            expect(steps.map((s) => s.status)).toEqual(expected)
            for (const [i, step] of steps.entries()) {
                expect(isOrderKey(step.position)).toBe(true)
                if (i > 0) expect(steps[i - 1]!.position < step.position).toBe(true)
            }
        }
    })

    it('breaks a tie by id, and a step dropped into it gets a key between', async () => {
        const trackerId = (await makeApplicationTracker()).id
        const make = (id: string, position: string) =>
            makeApplicationTrackerStatus({
                id,
                status: id,
                applicationTrackerId: trackerId,
                position,
            })
        // Two devices inserting at the same spot write the same key.
        await make('b', 'a0')
        await make('a', 'a0')
        await make('c', 'a1')
        const order = async () =>
            (await GetApplicationTrackerStatusesForTracker(trackerId))
                .sort(compareStatuses)
                .map((s) => [s.id, s.position])
        expect((await order()).map(([id]) => id)).toEqual(['a', 'b', 'c'])

        await MoveApplicationTrackerStatus('c', 'b', false)
        const after = await order()
        expect(after.map(([id]) => id)).toEqual(['a', 'c', 'b'])
        expect(after[0]![1]).toBe('a0')
        expect(after[0]![1]! < after[1]![1]! && after[1]![1]! < after[2]![1]!).toBe(true)
    })
})

describe('application status options', () => {
    it('list in sortOrder, then by id', async () => {
        await makeApplicationStatusOption({ id: 'c', status: 'C', sortOrder: 'a1' })
        await makeApplicationStatusOption({
            id: 'b',
            status: 'B',
            sortOrder: 'a0',
            objectCreated: isoDaysFromNow(-2),
        })
        await makeApplicationStatusOption({
            id: 'a',
            status: 'A',
            sortOrder: 'a0',
            objectCreated: isoDaysFromNow(-1),
        })
        await makeApplicationStatusOption({
            status: 'gone',
            sortOrder: 'a0',
            objectDeleted: isoDaysFromNow(-1),
        })

        expect((await GetAllApplicationStatusOptions()).map((o) => o.status)).toEqual([
            'A',
            'B',
            'C',
        ])
    })

    it.each(INVALID)('refuse %s on create and update', async (_label, bad) => {
        const valid = { status: 'Screen', icon: null, color: null, kind: null, sortOrder: 'a0' }
        await expect(CreateApplicationStatusOption({ ...valid, ...bad })).rejects.toThrow(AppError)

        const option = await GetApplicationStatusOption((await makeApplicationStatusOption()).id)
        await expect(UpdateApplicationStatusOption({ ...option!, ...bad })).rejects.toThrow(
            AppError,
        )
    })

    it.each([
        ['a number', 0],
        ['an empty key', ''],
        ['a key with no head', '0'],
        ['a key with a trailing zero', 'a00'],
    ])('refuse %s as the sortOrder on create and update', async (_label, sortOrder) => {
        const bad = { status: 'Screen', icon: null, color: null, kind: null, sortOrder } as never
        await expect(CreateApplicationStatusOption(bad)).rejects.toThrow(AppError)

        const option = await GetApplicationStatusOption((await makeApplicationStatusOption()).id)
        await expect(
            UpdateApplicationStatusOption({ ...option!, sortOrder } as never),
        ).rejects.toThrow(AppError)
    })

    it('create without a sortOrder goes after every option, deleted ones too', async () => {
        await makeApplicationStatusOption({ status: 'Live', sortOrder: 'a2' })
        await makeApplicationStatusOption({
            status: 'Gone',
            sortOrder: 'a5',
            objectDeleted: isoDaysFromNow(-1),
        })
        const id = await CreateApplicationStatusOption({
            status: 'New',
            icon: null,
            color: null,
            kind: null,
        })
        expect((await GetApplicationStatusOption(id))!.sortOrder).toBe(keyBetween('a5', null))
    })

    it('a move is one update with a key between the new neighbours', async () => {
        const [a, b, c] = await Promise.all(
            ['A', 'B', 'C'].map((status, i) =>
                makeApplicationStatusOption({ status, sortOrder: firstKeys(3)[i] }),
            ),
        )
        const moved = await UpdateApplicationStatusOption({
            ...(await GetApplicationStatusOption(c!.id))!,
            sortOrder: keyBetween(a!.sortOrder, b!.sortOrder),
        })
        expect(moved.sortOrder).not.toBe(c!.sortOrder)
        expect((await GetAllApplicationStatusOptions()).map((o) => o.status)).toEqual([
            'A',
            'C',
            'B',
        ])
    })

    it('reset soft-deletes the current list and writes the defaults', async () => {
        const custom = await makeApplicationStatusOption({ status: 'Custom' })

        const deletedEarlier = await makeApplicationStatusOption({ status: 'Gone' })
        await DeleteApplicationStatusOption(deletedEarlier.id)

        const reset = await ResetApplicationStatusOptions()

        // Only the rows this reset replaced, so its undo leaves an earlier delete alone.
        expect(reset.replaced).toEqual([custom.id])
        expect(
            reset.options.map(({ status, icon, color, kind, sortOrder }) => ({
                status,
                icon,
                color,
                kind,
                sortOrder,
            })),
        ).toEqual(
            DEFAULT_STATUS_OPTIONS.map((o, i) => ({
                ...o,
                sortOrder: firstKeys(DEFAULT_STATUS_OPTIONS.length)[i],
            })),
        )
        expect(
            (await rawRow(schema.applicationStatusOptionTable, custom.id))?.objectDeleted,
        ).not.toBeNull()
    })

    it('reset leaves the timeline steps that copied an option untouched', async () => {
        await makeApplicationStatusOption({ status: 'Custom', icon: 'phone', color: '#3b82f6' })
        const step = await makeApplicationTrackerStatus({
            status: 'Custom',
            icon: 'phone',
            color: '#3b82f6',
        })

        await ResetApplicationStatusOptions()

        expect(await GetApplicationTrackerStatus(step.id)).toMatchObject({
            status: 'Custom',
            icon: 'phone',
            color: '#3b82f6',
        })
    })

    describe('swap', () => {
        it('restores one set and deletes the other, returning the list after', async () => {
            const old = await makeApplicationStatusOption({ status: 'Custom' })
            const { options, replaced } = await ResetApplicationStatusOptions()

            const after = await SwapApplicationStatusOptions(
                replaced,
                options.map((o) => o.id),
            )

            expect(after.map((o) => o.id)).toEqual([old.id])
            expect(await GetAllApplicationStatusOptions()).toEqual(after)
        })

        it('leaves alone rows already the way it puts them', async () => {
            const kept = await makeApplicationStatusOption({ status: 'Kept' })
            const gone = await makeApplicationStatusOption({ status: 'Gone' })
            await DeleteApplicationStatusOption(gone.id)

            const after = await SwapApplicationStatusOptions([kept.id], [gone.id])

            expect(after.map((o) => o.id)).toEqual([kept.id])
        })

        it('changes nothing when a write fails partway', async () => {
            const old = await makeApplicationStatusOption({ status: 'Old', sortOrder: 'a0' })
            const fresh = await makeApplicationStatusOption({ status: 'New', sortOrder: 'a1' })
            await DeleteApplicationStatusOption(old.id)
            // Fails the delete, which runs after the restore has already written.
            await writableDb().run(
                sql.raw(`CREATE TRIGGER fail_swap BEFORE UPDATE ON applicationStatusOption_table
                    WHEN NEW.id = '${fresh.id}' BEGIN SELECT RAISE(ABORT, 'db down'); END`),
            )
            try {
                await expect(SwapApplicationStatusOptions([old.id], [fresh.id])).rejects.toThrow()
            } finally {
                await writableDb().run(sql`DROP TRIGGER fail_swap`)
            }

            expect((await GetAllApplicationStatusOptions()).map((o) => o.id)).toEqual([fresh.id])
        })
    })
})

describe('defaults added after the list was written (SET-123)', () => {
    afterEach(() => setLanguage(null))

    const names = async () => (await GetAllApplicationStatusOptions()).map((o) => o.status)

    /** A user from a release before the later defaults, with this list. */
    async function olderUser(options: { status: string; kind: StatusKind | null }[]) {
        await makeUser()
        const keys = firstKeys(options.length)
        return Promise.all(
            options.map((o, i) => makeApplicationStatusOption({ ...o, sortOrder: keys[i]! })),
        )
    }

    it('go after the last offer and rejected statuses, leaving the rest as they were', async () => {
        const later = ['counter', 'withdrawn']
        await olderUser(
            DEFAULT_STATUS_OPTIONS.filter((o) => !later.includes(o.kind!)).map((o) => ({
                status: `My ${o.status}`,
                kind: o.kind,
            })),
        )
        const before = await GetAllApplicationStatusOptions()

        await AddLaterDefaultStatuses()

        const after = await GetAllApplicationStatusOptions()
        expect(after.map((o) => o.kind)).toEqual(DEFAULT_STATUS_OPTIONS.map((o) => o.kind))
        expect(after.filter((o) => !later.includes(o.kind!))).toEqual(before)
    })

    it('go last, in order, in a list with neither kind, named in the app language', async () => {
        await olderUser([{ status: 'Beworben', kind: 'applied' }])
        setLanguage('de')
        await AddLaterDefaultStatuses()
        expect(await names()).toEqual(['Beworben', 'Gegenangebot', 'Zurückgezogen'])
    })

    it('skip a kind the list has, or had, and a name it uses', async () => {
        const [, pulled] = await olderUser([
            { status: 'counteroffer', kind: null },
            { status: 'Pulled out', kind: 'withdrawn' },
        ])
        await DeleteApplicationStatusOption(pulled!.id)
        await AddLaterDefaultStatuses()
        expect(await names()).toEqual(['counteroffer'])
    })

    it('leave an emptied list empty', async () => {
        await olderUser([])
        await AddLaterDefaultStatuses()
        expect(await names()).toEqual([])
    })

    it('are added once, so one removed stays gone even after its row is purged', async () => {
        await olderUser([{ status: 'Applied', kind: 'applied' }])
        await AddLaterDefaultStatuses()
        await writableDb()
            .delete(schema.applicationStatusOptionTable)
            .where(sql`kind = 'withdrawn'`)
        await AddLaterDefaultStatuses()
        expect(await names()).toEqual(['Applied', 'Counteroffer'])
    })

    it('are not offered again to a new user who removed them', async () => {
        await createSingletonRows()
        await writableDb()
            .delete(schema.applicationStatusOptionTable)
            .where(sql`kind = 'withdrawn'`)
        const before = await names()
        await AddLaterDefaultStatuses()
        expect(await names()).toEqual(before)
    })
})
