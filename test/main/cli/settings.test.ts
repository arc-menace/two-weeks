// `searches`, `statuses`, `rules` and `settings` over a real socket and a real
// migrated database, so every write meets the handler the Settings page uses.
// Each delete is undone with the restore it printed.
import { mkdtemp } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { restore } from '../../../src/cli/commands/restore'
import {
    addSearch,
    deleteSearch,
    editSearch,
    listSearches,
    useSearch,
} from '../../../src/cli/commands/searches'
import {
    SETTINGS,
    addRule,
    addStatus,
    deleteRule,
    deleteStatus,
    editRule,
    editStatus,
    listRules,
    listStatuses,
    resetStatuses,
    setSetting,
    showSettings,
} from '../../../src/cli/commands/settings'
import { CliError, connect, type Connection } from '../../../src/cli/connection'
import { day, startOfToday } from '../../../src/cli/format'
import type { Output } from '../../../src/cli/spec'
import { LAST_JOB_SEARCH_ERROR } from '../../../src/shared/jobSearch'
import { tm } from '../../../src/i18n'
import { firstKeys, keyBetween } from '../../../src/shared/orderKey'
import { startRpcServer, type RpcServer } from '../../../src/rpc/server'
import { setupTestDb, testDir } from '../helpers/db'
import {
    makeApplicationStatusOption,
    makeApplicationTracker,
    makeJobSearch,
    makeUser,
} from '../helpers/factories'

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

/** Runs the restore argv a delete put in its data. */
function undo(output: Output) {
    const [, kind, id, ...rest] = (output.data as { restore: string[] }).restore
    const values: Record<string, string> = {}
    for (let i = 0; i < rest.length; i += 2) values[rest[i]!.replace(/^--/, '')] = rest[i + 1]!
    return restore(app, kind!, id!, values)
}

const activeId = async () => (await app.call('deviceSettings:get'))?.activeJobSearchId

describe('searches add', () => {
    it('starts today with the default icon and becomes current', async () => {
        await makeUser()
        const out = await addSearch(app, '  Spring push ', {})
        const search = out.data as { id: string; name: string; icon: string; startDate: Date }
        expect(search.name).toBe('Spring push')
        expect(search.icon).toBe('briefcase')
        expect(day(search.startDate)).toBe(day(startOfToday()))
        expect(await activeId()).toBe(search.id)
        expect(out.text).toBe(`Added ${search.id.slice(0, 8)}  Spring push, now the current search`)
    })

    it('stores --start, --end and --icon', async () => {
        await makeUser()
        const out = await addSearch(app, 'Old', {
            start: '2026-01-05',
            end: '2026-03-01',
            icon: 'rocket',
        })
        const search = out.data as { icon: string; startDate: Date; endDate: Date }
        expect([day(search.startDate), day(search.endDate), search.icon]).toEqual([
            '2026-01-05',
            '2026-03-01',
            'rocket',
        ])
    })

    it("prints the app's error for an end before the start", async () => {
        await makeUser()
        const err = await failure(() =>
            addSearch(app, 'Backwards', { start: '2026-03-01', end: '2026-01-01' }),
        )
        expect(err.exitCode).toBe(1)
        expect(err.message).toContain('The end date is before the start date')
    })
})

describe('searches edit', () => {
    it('--finish ends the search today', async () => {
        const search = await makeJobSearch({ name: 'Open' })
        const out = await editSearch(app, search.id, { finish: true })
        expect(day((out.data as { endDate: Date }).endDate)).toBe(day(startOfToday()))
        expect(out.text).toMatch(/^Updated \w{8} {2}Open \(\d{4}-\d\d-\d\d to \d{4}-\d\d-\d\d\)$/)
    })

    it('refuses --finish with --end, and no flags at all', async () => {
        const search = await makeJobSearch({ name: 'Open' })
        const both = await failure(() =>
            editSearch(app, search.id, { finish: true, end: '2026-01-01' }),
        )
        expect(both.message).toBe('Give --end or --finish, not both')
        const none = await failure(() => editSearch(app, search.id, {}))
        expect(none.exitCode).toBe(2)
        expect(none.message).toBe(
            'Nothing to change. Give --name, --icon, --start, --end or --finish.',
        )
    })

    it('finds the search by exact name in any case, or by id prefix', async () => {
        const search = await makeJobSearch({ name: 'Nursing' })
        await editSearch(app, 'nURSING', { name: 'Nursing 2' })
        await editSearch(app, search.id.slice(0, 6), { icon: 'heart' })
        const saved = await app.call('jobSearch:get', search.id)
        expect([saved?.name, saved?.icon]).toEqual(['Nursing 2', 'heart'])
    })
})

describe('searches list', () => {
    it('marks the current search and counts its applications', async () => {
        await makeUser()
        expect((await listSearches(app)).text).toBe('No job searches.')
        const open = await makeJobSearch({ name: 'Open', startDate: '2026-02-01T12:00:00.000Z' })
        const done = await makeJobSearch({
            name: 'Done',
            startDate: '2025-06-01T12:00:00.000Z',
            endDate: '2025-09-01T12:00:00.000Z',
        })
        await makeApplicationTracker({ jobSearchId: open.id })
        await makeApplicationTracker({ jobSearchId: open.id })
        await useSearch(app, 'Open')
        const cells = (await listSearches(app)).text.split('\n').map((line) => line.split(/ {2,}/))
        expect(cells[0]).toEqual(['ID', 'NAME', 'START', 'END', 'APPS'])
        expect(cells.slice(1)).toEqual([
            [open.id.slice(0, 8), '*', 'Open', '2026-02-01', '2'],
            [done.id.slice(0, 8), 'Done', '2025-06-01', '2025-09-01', '0'],
        ])
    })
})

describe('searches use', () => {
    it('moves the current mark', async () => {
        const first = await makeJobSearch({ name: 'First' })
        const second = await makeJobSearch({ name: 'Second' })
        await makeUser({ activeJobSearchId: first.id })
        const out = await useSearch(app, 'second')
        expect(out.text).toBe(`Now using ${second.id.slice(0, 8)}  Second`)
        const rows = (await listSearches(app)).data as { name: string; active: boolean }[]
        expect(rows.filter((r) => r.active).map((r) => r.name)).toEqual(['Second'])
    })
})

describe('searches delete', () => {
    it('needs --yes when it takes applications, and restores them with it', async () => {
        const search = await makeJobSearch({ name: 'Busy' })
        await makeJobSearch({ name: 'Other' })
        const tracker = await makeApplicationTracker({ jobSearchId: search.id })
        await makeApplicationTracker({ jobSearchId: search.id })

        const refused = await failure(() => deleteSearch(app, 'Busy', {}))
        expect(refused.exitCode).toBe(2)
        expect(refused.message).toBe(
            'This also deletes its 2 applications. Run again with --yes to delete.',
        )

        const out = await deleteSearch(app, 'Busy', { yes: true })
        expect(out.text).toBe(
            `Deleted "Busy" and its 2 applications\nUndo with: two-weeks restore search ${search.id}`,
        )
        expect(await app.call('applicationTracker:get', tracker.id)).toBeNull()

        await undo(out)
        expect(await app.call('jobSearch:get', search.id)).not.toBeNull()
        expect(await app.call('applicationTracker:get', tracker.id)).not.toBeNull()
    })

    it('deletes an empty search without --yes', async () => {
        const search = await makeJobSearch({ name: 'Empty' })
        await makeJobSearch({ name: 'Other' })
        const out = await deleteSearch(app, search.id, {})
        expect(out.text).toBe(`Deleted "Empty"\nUndo with: two-weeks restore search ${search.id}`)
        await undo(out)
        expect(await app.call('jobSearch:get', search.id)).not.toBeNull()
    })

    it('refuses the last search before asking for --yes, as the call channel does', async () => {
        const search = await makeJobSearch({ name: 'Only' })
        await makeApplicationTracker({ jobSearchId: search.id })
        const err = await failure(() => deleteSearch(app, 'Only', {}))
        expect(err.message).toBe(tm(LAST_JOB_SEARCH_ERROR))
        await expect(app.call('jobSearch:delete', search.id)).rejects.toThrow(
            tm(LAST_JOB_SEARCH_ERROR),
        )
        expect(await app.call('jobSearch:get', search.id)).not.toBeNull()
    })
})

describe('statuses', () => {
    it('add guesses the kind from the name, with the default color, at the end', async () => {
        await makeApplicationStatusOption({ status: 'Applied', sortOrder: 'a0' })
        const out = await addStatus(app, 'Phone screen', {})
        const option = out.data as { kind: string; color: string; sortOrder: string; id: string }
        expect([option.kind, option.color, option.sortOrder]).toEqual([
            'interview',
            '#007b67',
            keyBetween('a0', null),
        ])
        expect(out.text).toBe(`Added ${option.id.slice(0, 8)}  Phone screen (counts as Interview)`)
    })

    it('edit --name moves a guessed kind with the name, but keeps a picked one', async () => {
        await makeApplicationStatusOption({ status: 'Applied', kind: 'applied' })
        await makeApplicationStatusOption({ status: 'Coffee chat', kind: 'interview' })
        const followed = await editStatus(app, 'applied', { name: 'Rejected' })
        expect((followed.data as { kind: string }).kind).toBe('rejected')
        const id = (followed.data as { id: string }).id
        expect(followed.text).toBe(`Updated ${id.slice(0, 8)}  Rejected (counts as Rejected)`)
        const kept = await editStatus(app, 'Coffee chat', { name: 'Saved for later' })
        expect((kept.data as { kind: string }).kind).toBe('interview')
    })

    it("edit --icon '' clears it, and a bad color prints the app's error", async () => {
        const option = await makeApplicationStatusOption({ status: 'Offer', icon: 'star' })
        const out = await editStatus(app, option.id, { icon: '' })
        expect((out.data as { icon: string | null }).icon).toBeNull()
        const err = await failure(() => editStatus(app, 'Offer', { color: 'red' }))
        expect(err.message).toContain("'red' is not a valid color")
    })

    it('delete then restore puts it back in its place', async () => {
        for (const [i, status] of ['Saved', 'Applied', 'Offer'].entries())
            await makeApplicationStatusOption({ status, sortOrder: firstKeys(3)[i], kind: null })
        const out = await deleteStatus(app, 'Applied')
        expect(out.text).toMatch(/^Deleted \w{8} {2}Applied\nUndo with: two-weeks restore status /)
        const names = async () =>
            ((await listStatuses(app)).data as { status: string }[]).map((o) => o.status)
        expect(await names()).toEqual(['Saved', 'Offer'])
        await undo(out)
        expect(await names()).toEqual(['Saved', 'Applied', 'Offer'])
    })

    it('list prints name, kind, icon and color, None for no kind', async () => {
        expect((await listStatuses(app)).text).toBe('No statuses.')
        const applied = await makeApplicationStatusOption({
            status: 'Applied',
            kind: 'applied',
            icon: 'paper-plane',
            color: '#123456',
            sortOrder: 'a0',
        })
        const chat = await makeApplicationStatusOption({
            status: 'Coffee chat',
            kind: null,
            icon: null,
            color: null,
            sortOrder: 'a1',
        })
        const cells = (await listStatuses(app)).text.split('\n').map((line) => line.split(/ {2,}/))
        expect(cells).toEqual([
            ['ID', 'NAME', 'COUNTS AS', 'ICON', 'COLOR'],
            [applied.id.slice(0, 8), 'Applied', 'Applied', 'paper-plane', '#123456'],
            [chat.id.slice(0, 8), 'Coffee chat', 'None'],
        ])
    })

    it('reset needs --yes, then writes the defaults', async () => {
        await makeApplicationStatusOption({ status: 'Mine' })
        const refused = await failure(() => resetStatuses(app, {}))
        expect(refused.exitCode).toBe(2)
        expect(refused.message).toBe(
            'This replaces all statuses with the defaults. Run again with --yes to reset.',
        )
        const out = await resetStatuses(app, { yes: true })
        expect(out.text).toBe(
            'Reset statuses to the defaults: Saved, Applied, Recruiter Screening, Interview, Followed up, Offer Received, Counteroffer, Offer Accepted, Ghosted, Rejected, Withdrawn',
        )
    })
})

describe('rules', () => {
    it('add --pays-at-least 150k --con stores hundredths a year, weight 3', async () => {
        const out = await addRule(app, { 'pays-at-least': '150k', con: true })
        expect(out.data).toMatchObject({
            side: 'con',
            weight: 3,
            title: null,
            condition: { type: 'payAtLeast', amount: 15_000_000 },
        })
        expect(out.text).toMatch(/^Added \w{8} {2}−3 Pays 150K\+\/yr$/)
    })

    it('needs exactly one condition', async () => {
        expect((await failure(() => addRule(app, {}))).message).toBe(
            'Give a condition, like --pays-at-least 150k',
        )
        const two = await failure(() => addRule(app, { 'no-benefits': true, offers: 'pto' }))
        expect(two.message).toBe('Give one condition, not several')
    })

    it('takes --condition JSON, refusing bad JSON and bad conditions', async () => {
        const out = await addRule(app, { condition: '{"type":"noBenefits"}' })
        expect(out.data).toMatchObject({ condition: { type: 'noBenefits' } })
        const bad = await failure(() => addRule(app, { condition: '{nope' }))
        expect(bad.exitCode).toBe(2)
        expect(bad.message).toBe(`--condition must be JSON, like '{"type":"noBenefits"}'`)
        const invalid = await failure(() => addRule(app, { condition: '{"type":"nope"}' }))
        expect(invalid.message).toContain('the rule has no valid condition')
    })

    it("edit --title '' falls back to the condition's description", async () => {
        const added = await addRule(app, { workplace: 'remote', title: 'Remote!' })
        const id = (added.data as { id: string }).id
        expect((await editRule(app, id, { title: '' })).text).toBe(
            `Updated ${id.slice(0, 8)}  +3 Remote`,
        )
        const rows = await listRules(app)
        expect(rows.text).toContain('Remote')
        expect((rows.data as { title: string | null }[])[0]!.title).toBeNull()
    })

    it('delete then restore brings the rule back', async () => {
        const added = await addRule(app, { 'unlimited-pto': true })
        const id = (added.data as { id: string }).id
        const out = await deleteRule(app, id.slice(0, 6))
        expect(out.text).toBe(
            `Deleted ${id.slice(0, 8)}  +3 Unlimited PTO\nUndo with: two-weeks restore rule ${id}`,
        )
        expect((await listRules(app)).text).toBe('No rules.')
        await undo(out)
        expect(((await listRules(app)).data as { id: string }[]).map((r) => r.id)).toEqual([id])
    })
})

describe('settings set', () => {
    const user = async () => await app.call('user:get')

    it('turns a switch off, and refuses a value that is not on or off', async () => {
        await makeUser()
        expect((await setSetting(app, 'auto-complete', 'off')).text).toBe(
            'auto-complete is now off',
        )
        expect((await user()).autoCompleteStatuses).toBe(false)
        const err = await failure(() => setSetting(app, 'ai', 'maybe'))
        expect(err.message).toBe('ai takes on or off')
    })

    it("turns AI on in this machine's settings and leaves the user row alone", async () => {
        await makeUser({ firstName: 'Ada' })
        const before = await user()
        expect((await setSetting(app, 'ai', 'on')).text).toBe('ai is now on')
        expect((await app.call('deviceSettings:get'))?.aiFeaturesEnabled).toBe(true)
        expect(await user()).toEqual(before)
        expect((await showSettings(app)).data).toMatchObject({ ai: true, 'auto-complete': true })
    })

    it('sets the goal and turns it off', async () => {
        await makeUser()
        await setSetting(app, 'goal', '5')
        expect((await user()).applicationGoalCount).toBe(5)
        expect((await setSetting(app, 'goal', 'off')).text).toBe('goal is now off')
        expect((await user()).applicationGoalCount).toBeNull()
    })

    it('reads the pay target as Settings does', async () => {
        await makeUser()
        await setSetting(app, 'pay-target', '150k')
        expect((await user()).targetAnnualPay).toBe(15_000_000)
        const err = await failure(() => setSetting(app, 'pay-target', 'abc'))
        expect(err.message).toBe('pay-target must be a yearly amount, like 150k')
    })

    it('upper-cases the currency and clears it with an empty value', async () => {
        await makeUser()
        await setSetting(app, 'currency', 'usd')
        expect((await user()).currency).toBe('USD')
        expect((await setSetting(app, 'currency', '')).text).toBe('Cleared currency')
        expect((await user()).currency).toBeNull()
    })

    it('switches a resume check off and on, leaving the other checks and limits as stored', async () => {
        await makeUser({
            resumeValidation: JSON.stringify({ disabled: ['fonts'], maxPages: 2 }),
        })
        await setSetting(app, 'check-page-count', 'off')
        expect((await user()).resumeValidation).toEqual({
            disabled: ['pages', 'fonts'],
            maxPages: 2,
            maxFileSizeKb: 1024,
        })
        await setSetting(app, 'check-page-count', 'on')
        expect((await user()).resumeValidation.disabled).toEqual(['fonts'])
    })

    it("prints the app's error for a page limit out of range, and refuses off", async () => {
        await makeUser()
        const err = await failure(() => setSetting(app, 'page-limit', '30'))
        expect(err.exitCode).toBe(1)
        expect(err.message).toContain('Resume checks need a page limit of 1 to 20')
        expect((await failure(() => setSetting(app, 'page-limit', 'off'))).message).toBe(
            'page-limit must be a whole number',
        )
    })

    it('lists the settings for an unknown key', async () => {
        const err = await failure(() => setSetting(app, 'nope', '1'))
        expect(err.exitCode).toBe(2)
        expect(err.message).toMatch(/^Unknown setting "nope"\. Settings: auto-complete, /)
    })

    it('show has one entry per key', async () => {
        await makeUser()
        const out = await showSettings(app)
        expect(Object.keys(out.data as object)).toEqual(SETTINGS.map((s) => s.key))
    })

    it('show prints each setting as set uses it', async () => {
        await makeUser({
            autoCompleteStatuses: false,
            saveEditsWithoutAsking: true,
            applicationGoalCount: 5,
            ghostedAfterDays: 21,
            targetAnnualPay: 15_000_000,
            currency: 'USD',
            homeAddress: null,
        })
        await setSetting(app, 'check-page-count', 'off')
        const [header, ...lines] = (await showSettings(app)).text.split('\n')
        expect(header!.split(/ {2,}/)).toEqual(['SETTING', 'VALUE'])
        const shown = Object.fromEntries(
            lines.map((line): [string, string] => [
                line.split(' ')[0]!,
                line.replace(/^\S+ */, ''),
            ]),
        )
        expect(shown).toMatchObject({
            'auto-complete': 'off',
            'save-without-asking': 'on',
            goal: '5',
            'ghosted-after': '21 days',
            'pay-target': '150000',
            currency: 'USD',
            'check-page-count': 'off',
        })
        expect(Object.keys(shown)).toEqual(SETTINGS.map((s) => s.key))
    })
})
