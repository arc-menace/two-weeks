// Timeline step commands over a real socket and database: what `apps step`'s
// time flags save, what an edit changes and leaves alone, bulk marking, moves
// and the date-order rule, and deletes that the printed restore puts back.
import { mkdtemp } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { restore } from '../../../src/cli/commands/restore'
import { addStep, deleteStep, editStep, markSteps, moveStep } from '../../../src/cli/commands/steps'
import { CliError, connect, type Connection } from '../../../src/cli/connection'
import type { Values } from '../../../src/cli/spec'
import type {
    ApplicationTracker,
    ApplicationTrackerStatus,
    NewApplicationTrackerStatus,
} from '../../../src/models'
import { startRpcServer, type RpcServer } from '../../../src/rpc/server'
import { setupTestDb, testDir } from '../helpers/db'
import {
    makeApplicationStatusOption,
    makeApplicationTracker,
    makeApplicationTrackerStatus,
    makeCompensation,
    makeJobListing,
    makeJobSearch,
    makeUser,
} from '../helpers/factories'
import { compareStatuses } from '../../../src/shared/applicationStatus'

setupTestDb()

let server: RpcServer
let app: Connection

beforeEach(async () => {
    const userData = await mkdtemp(path.join(testDir(), 'userData-'))
    server = await startRpcServer(userData, {
        status: vi.fn(),
        showWindow: vi.fn(),
        quit: vi.fn(),
        onActivity: vi.fn(),
    })
    vi.stubEnv('TWOWEEKS_USER_DATA', userData)
    app = (await connect('dev', true)).connection
})

afterEach(async () => {
    app.close()
    await server.close()
    vi.unstubAllEnvs()
})

async function failure(run: () => Promise<unknown>): Promise<CliError> {
    try {
        await run()
    } catch (err) {
        if (err instanceof CliError) return err
        throw err
    }
    throw new Error('expected a CliError')
}

/** Runs a printed `restore ...` argv as the CLI would parse it. */
async function runRestore(argv: string[]) {
    const [, kind, id, ...rest] = argv
    const values: Values = {}
    for (let i = 0; i < rest.length; i += 2) values[rest[i]!.replace(/^--/, '')] = rest[i + 1]
    return restore(app, kind!, id!, values)
}

let tracker: { id: string }

beforeEach(async () => {
    const search = await makeJobSearch()
    await makeUser({ activeJobSearchId: search.id })
    const listing = await makeJobListing({ jobTitle: 'Engineer' })
    tracker = await makeApplicationTracker({ jobSearchId: search.id, jobListingId: listing.id })
    await makeApplicationStatusOption({
        status: 'Interview',
        kind: 'interview',
        icon: 'comments',
        color: '#3b82f6',
    })
    await makeApplicationStatusOption({
        status: 'Offer',
        kind: 'offer',
        icon: 'handshake',
        color: '#16a34a',
    })
    await makeApplicationStatusOption({ status: 'Applied', kind: 'applied' })
})

/** The tracker's steps in timeline order. */
const steps = async () =>
    [
        ...((await app.call('applicationTracker:get', tracker.id)) as ApplicationTracker).statuses,
    ].sort(compareStatuses)

const stepNamed = async (status: string) => (await steps()).find((s) => s.status === status)!

/** A step written through the handler, so it is placed as the window places it. */
async function makeStep(fields: Partial<NewApplicationTrackerStatus> = {}) {
    const id = await app.call('applicationTrackerStatus:create', {
        applicationTrackerId: tracker.id,
        status: 'Interview',
        title: null,
        eventDate: new Date(2026, 10, 3),
        eventHasTime: false,
        durationMinutes: null,
        location: null,
        contactMethod: null,
        completed: null,
        icon: 'comments',
        color: '#3b82f6',
        kind: 'interview',
        compensationId: null,
        ...fields,
    })
    return (await app.call('applicationTrackerStatus:get', id)) as ApplicationTrackerStatus
}

describe('the time flags on apps step', () => {
    it('saves a time with the default hour, or the duration given', async () => {
        await addStep(app, tracker.id, 'Interview', { date: '2026-11-03', time: [14, 30] })
        await addStep(app, tracker.id, 'Offer', {
            date: '2026-11-04',
            time: [9, 0],
            duration: 45,
        })
        const interview = await stepNamed('Interview')
        expect(interview).toMatchObject({
            eventDate: new Date(2026, 10, 3, 14, 30),
            eventHasTime: true,
            durationMinutes: 60,
        })
        expect((await stepNamed('Offer')).durationMinutes).toBe(45)
    })

    it('refuses a duration without a time and adds nothing', async () => {
        const err = await failure(() => addStep(app, tracker.id, 'Interview', { duration: 30 }))
        expect(err.message).toBe('A duration needs a time.')
        expect(await steps()).toEqual([])
    })

    it('saves a blank location as none', async () => {
        await addStep(app, tracker.id, 'Interview', { location: '  ' })
        await addStep(app, tracker.id, 'Offer', { location: ' zoom.us/j/1 ' })
        expect((await stepNamed('Interview')).location).toBeNull()
        expect((await stepNamed('Offer')).location).toBe('zoom.us/j/1')
    })

    it('reads a bad time as a usage error', async () => {
        const { commands } = await import('../../../src/cli/commands/steps')
        const command = commands.find((c) => c.usage.startsWith('apps step'))!
        const err = await failure(() =>
            command.run(app, [tracker.id, 'Interview'], { time: '25:00' }),
        )
        expect(err.exitCode).toBe(2)
        expect(err.message).toBe('--time must be HH:MM, like 14:30')
        expect(await steps()).toEqual([])
    })
})

describe('editing a step', () => {
    it('changes only the field given, and an empty value clears it', async () => {
        const step = await makeStep({ title: 'Panel', location: 'Office' })
        await editStep(app, step.id, { title: 'Final round' })
        expect(await stepNamed('Interview')).toMatchObject({
            title: 'Final round',
            location: 'Office',
            eventDate: step.eventDate,
            kind: 'interview',
        })
        const out = await editStep(app, step.id, { title: '' })
        expect((await stepNamed('Interview')).title).toBeNull()
        expect(out.text).toBe(`Updated ${step.id.slice(0, 8)}  Interview on 2026-11-03 — Engineer`)
    })

    it("copies the new status's kind, icon and color", async () => {
        const step = await makeStep()
        await editStep(app, step.id.slice(0, 6), { status: 'offer' })
        expect(await stepNamed('Offer')).toMatchObject({
            kind: 'offer',
            icon: 'handshake',
            color: '#16a34a',
        })
    })

    it('keeps a look the user changed, and still takes the kind', async () => {
        const step = await makeStep({ icon: 'star', color: '#ec4899' })
        await editStep(app, step.id, { status: 'Offer' })
        expect(await stepNamed('Offer')).toMatchObject({
            kind: 'offer',
            icon: 'star',
            color: '#ec4899',
        })
    })

    it('drops the time and duration with the date', async () => {
        const step = await makeStep({
            eventDate: new Date(2026, 10, 3, 10, 0),
            eventHasTime: true,
            durationMinutes: 30,
        })
        await editStep(app, step.id, { date: '' })
        expect(await stepNamed('Interview')).toMatchObject({
            eventDate: null,
            eventHasTime: false,
            durationMinutes: null,
        })
    })

    it('adds a time with the default hour and keeps the day', async () => {
        const step = await makeStep()
        await editStep(app, step.id, { time: '9:15' })
        expect(await stepNamed('Interview')).toMatchObject({
            eventDate: new Date(2026, 10, 3, 9, 15),
            eventHasTime: true,
            durationMinutes: 60,
        })
        await editStep(app, step.id, { date: '2026-11-10' })
        expect((await stepNamed('Interview')).eventDate).toEqual(new Date(2026, 10, 10, 9, 15))
    })

    it('saves --done, --not-done and --auto as true, false and by date', async () => {
        const step = await makeStep()
        await editStep(app, step.id, { done: true })
        expect((await stepNamed('Interview')).completed).toBe(true)
        await editStep(app, step.id, { 'not-done': true })
        expect((await stepNamed('Interview')).completed).toBe(false)
        await editStep(app, step.id, { auto: true })
        expect((await stepNamed('Interview')).completed).toBeNull()
    })

    it('refuses two happened flags at once', async () => {
        const step = await makeStep()
        const err = await failure(() => editStep(app, step.id, { done: true, auto: true }))
        expect(err.exitCode).toBe(2)
        expect(err.message).toBe('Give only one of --done, --not-done or --auto')
    })

    it('says what to give when nothing is', async () => {
        const step = await makeStep()
        const err = await failure(() => editStep(app, step.id, {}))
        expect(err.exitCode).toBe(2)
        expect(err.message).toBe(
            'Nothing to change. Give --status, --title, --date, --time, --duration, --location, --done, --not-done or --auto.',
        )
    })

    it('lists the statuses for an unknown name', async () => {
        const step = await makeStep()
        const err = await failure(() => editStep(app, step.id, { status: 'Coffee chat' }))
        expect(err.message).toContain('No status named "Coffee chat". The statuses are:')
        expect((await stepNamed('Interview')).kind).toBe('interview')
    })

    it("refuses a kind that can't carry the step's pay", async () => {
        const pay = await makeCompensation()
        const step = await makeStep({
            status: 'Offer',
            kind: 'offer',
            compensationId: pay.id,
        })
        const err = await failure(() => editStep(app, step.id, { status: 'Interview' }))
        expect(err.message).toBe(
            'Only a step that counts as Offer, Counteroffer or Accepted can carry pay. Remove its pay first.',
        )
        expect((await stepNamed('Offer')).kind).toBe('offer')
    })

    it('lists every step a prefix matches, across applications', async () => {
        const listing = await makeJobListing({ jobTitle: 'Designer' })
        const other = await makeApplicationTracker({ jobListingId: listing.id })
        // Chosen ids, so two steps on different applications share a prefix.
        await makeApplicationTrackerStatus({
            id: 'abcd0000-0000-4000-8000-000000000001',
            applicationTrackerId: tracker.id,
            eventDate: new Date(2026, 10, 3).toISOString(),
        })
        await makeApplicationTrackerStatus({
            id: 'abcd0000-0000-4000-8000-000000000002',
            applicationTrackerId: other.id,
            eventDate: new Date(2026, 10, 4).toISOString(),
        })
        const err = await failure(() => editStep(app, 'abcd', { title: 'x' }))
        const [head, ...matches] = err.message.split('\n')
        expect(head).toBe('abcd matches more than one step:')
        expect(matches.sort()).toEqual([
            '  abcd0000-0000-4000-8000-000000000001  Applied on 2026-11-03 — Engineer',
            '  abcd0000-0000-4000-8000-000000000002  Applied on 2026-11-04 — Designer',
        ])
        const none = await failure(() => editStep(app, 'ffffffff-none', { title: 'x' }))
        expect(none.message).toBe('No step with id ffffffff-none')
        const short = await failure(() => editStep(app, 'ab', { title: 'x' }))
        expect(short.message).toBe('Give at least 4 characters of the step id')
    })
})

describe('marking steps in bulk', () => {
    it('marks every step given happened', async () => {
        const a = await makeStep()
        const b = await makeStep({ status: 'Applied', kind: 'applied', icon: null, color: null })
        const out = await markSteps(app, [a.id, b.id.slice(0, 6), a.id], {})
        expect((await steps()).map((s) => s.completed)).toEqual([true, true])
        // A repeated id is marked and listed once.
        expect(out.text).toBe(
            'Marked 2 steps happened:\n' +
                `  ${a.id.slice(0, 8)}  Interview on 2026-11-03 — Engineer\n` +
                `  ${b.id.slice(0, 8)}  Applied on 2026-11-03 — Engineer`,
        )
    })

    it('marks none when one id is wrong', async () => {
        const a = await makeStep()
        await failure(() => markSteps(app, [a.id, 'ffffffff-none'], {}))
        expect((await stepNamed('Interview')).completed).toBeNull()
    })

    it('marks them not happened with --not-done', async () => {
        const a = await makeStep({ completed: true })
        const out = await markSteps(app, [a.id], { notDone: true })
        expect((await stepNamed('Interview')).completed).toBe(false)
        expect(out.text).toBe(
            `Marked 1 step not happened:\n  ${a.id.slice(0, 8)}  Interview on 2026-11-03 — Engineer`,
        )
    })
})

describe('moving a step', () => {
    it('moves an undated step to the end', async () => {
        const first = await makeStep({ eventDate: null })
        const second = await makeStep({ status: 'Applied', kind: 'applied', eventDate: null })
        await moveStep(app, first.id, { last: true })
        expect((await steps()).map((s) => s.id)).toEqual([second.id, first.id])
    })

    it('asks for --clear-date before a move out of date order, and moves nothing', async () => {
        const early = await makeStep({ eventDate: new Date(2026, 10, 1) })
        const late = await makeStep({
            status: 'Offer',
            kind: 'offer',
            eventDate: new Date(2026, 10, 5),
        })
        const err = await failure(() => moveStep(app, late.id, { before: early.id }))
        expect(err.exitCode).toBe(2)
        expect(err.message).toBe(
            'Offer is dated 2026-11-05. Moving it there puts it out of date order, so its date will be cleared. Run again with --clear-date to move it.',
        )
        expect((await steps()).map((s) => s.id)).toEqual([early.id, late.id])

        const out = await moveStep(app, late.id, { before: early.id, clearDate: true })
        expect((await steps()).map((s) => s.id)).toEqual([late.id, early.id])
        expect((await stepNamed('Offer')).eventDate).toBeNull()
        expect(out.text).toBe(
            `Moved ${late.id.slice(0, 8)}  Offer, no date — Engineer before ${early.id.slice(0, 8)}, date cleared`,
        )
    })

    it('needs --before or --last', async () => {
        const step = await makeStep()
        const err = await failure(() => moveStep(app, step.id, {}))
        expect(err.exitCode).toBe(2)
        expect(err.message).toBe('Give --before <stepId> or --last')
    })
})

describe('deleting a step', () => {
    async function threeSteps() {
        const a = await makeStep({
            status: 'Applied',
            kind: 'applied',
            eventDate: new Date(2026, 10, 1),
        })
        const b = await makeStep({ eventDate: new Date(2026, 10, 2) })
        const c = await makeStep({
            status: 'Offer',
            kind: 'offer',
            eventDate: new Date(2026, 10, 3),
        })
        return [a, b, c]
    }

    it('prints a restore that puts it back after the step before it', async () => {
        const [a, b, c] = await threeSteps()
        const out = await deleteStep(app, b!.id)
        expect(out.text).toBe(
            `Deleted ${b!.id.slice(0, 8)}  Interview on 2026-11-02 — Engineer\n` +
                `Undo with: two-weeks restore step ${b!.id} --after ${a!.id}`,
        )
        expect((await steps()).map((s) => s.id)).toEqual([a!.id, c!.id])
        const argv = (out.data as { restore: string[] }).restore
        await runRestore(argv)
        expect((await steps()).map((s) => s.id)).toEqual([a!.id, b!.id, c!.id])
    })

    it('leaves out --after for the first step, and restores it first', async () => {
        const [a, b, c] = await threeSteps()
        const out = await deleteStep(app, a!.id)
        const argv = (out.data as { restore: string[] }).restore
        expect(argv).toEqual(['restore', 'step', a!.id])
        await runRestore(argv)
        expect((await steps()).map((s) => s.id)).toEqual([a!.id, b!.id, c!.id])
    })
})
