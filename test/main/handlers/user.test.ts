import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
    GetAllApplicationStatusOptions,
    UpdateApplicationStatusOption,
} from '../../../src/main/handlers/applicationStatusOptionHandler'
import {
    createSingletonRows,
    GetDeviceSettings,
    GetUser,
    UpdateDeviceSettings,
    UpdateUser,
} from '../../../src/main/handlers/userHandler'
import { setLanguage, uiLocale } from '../../../src/i18n'
import '../../../src/i18n/translations'
import { AppError } from '../../../src/main/handlers/shared'
import type { DeviceSettingsPatch, User, UserPatch } from '../../../src/models'
import { DEFAULT_STATUS_OPTIONS } from '../../../src/shared/applicationStatus'
import { asColumnPatch } from '../../../src/shared/columnPatch'
import { resumeValidationPatch } from '../../../src/shared/resumeValidation'
import { shortcutsPatch } from '../../../src/shared/shortcuts'
import { firstKeys } from '../../../src/shared/orderKey'
import * as schema from '../../../src/db/schema'
import { setupTestDb, testDir, writableDb } from '../helpers/db'
import { initTelemetry, setTelemetryConsent, track } from '../../../src/main/telemetry/telemetry'
import { recordUsage } from '../helpers/usage'
import { initActiveMonth } from '../../../src/main/telemetry/activeMonth'
import { isoDaysFromNow, makeJobSearch, makeUser, rawRow, versionOf } from '../helpers/factories'

setupTestDb()
// A failed assertion mustn't leave consent and a fake adapter on for later tests.
afterEach(() => initTelemetry({ crash: null, usage: null }))

// The rows as startup leaves them.
async function freshUser() {
    await createSingletonRows()
    return GetUser()
}
async function freshDevice() {
    await createSingletonRows()
    return GetDeviceSettings()
}

describe('GetUser', () => {
    it('throws before startup made the row, rather than letting a reader handle none', async () => {
        await expect(GetUser()).rejects.toThrow('user row missing')
    })
})

describe('createSingletonRows', () => {
    it('creates the user row with the column defaults', async () => {
        const user = await freshUser()
        expect(user).toMatchObject({
            id: schema.USER_ID,
            firstName: null,
            ghostedAfterDays: 30,
            applicationGoalCount: 10,
            applicationGoalPeriod: 'day',
            targetAnnualPay: null,
            currency: null,
            autoCompleteStatuses: true,
            calendarTarget: 'ics',
            calendarCustomLink: null,
            acceptedTosTimeStamp: null,
            onboardingCompletedAt: null,
        })
    })

    it('writes the default status options, in order', async () => {
        await createSingletonRows()
        const options = await GetAllApplicationStatusOptions()
        expect(
            options.map(({ status, icon, color, kind, sortOrder }) => ({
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
    })

    describe('a language picked during onboarding', () => {
        afterEach(() => setLanguage(null))
        const names = async () => (await GetAllApplicationStatusOptions()).map((o) => o.status)

        it('rewords the starting statuses, but not one the user renamed', async () => {
            await createSingletonRows()
            const [first] = await GetAllApplicationStatusOptions()
            await UpdateApplicationStatusOption({ ...first!, status: 'On my list' })
            await UpdateDeviceSettings({ language: 'de' })
            expect(uiLocale()).toBe('de')
            const german = DEFAULT_STATUS_OPTIONS.map((o) => o.status)
            expect(german[1]).toBe('Beworben')
            expect(await names()).toEqual(['On my list', ...german.slice(1)])
        })

        it('leaves them alone once onboarding is done', async () => {
            await createSingletonRows()
            await UpdateUser({ onboardingCompletedAt: new Date() })
            const before = await GetAllApplicationStatusOptions()
            await UpdateDeviceSettings({ language: 'fr' })
            expect(await GetAllApplicationStatusOptions()).toEqual(before)
        })

        it('must be one the app has', async () => {
            await createSingletonRows()
            await expect(UpdateDeviceSettings({ language: 'xx' as 'de' })).rejects.toThrow(
                'Unknown language',
            )
        })
    })

    it('leaves both rows as they are on a second call, without duplicating the status options', async () => {
        await createSingletonRows()
        const user = await UpdateUser({ firstName: 'Ada' })
        const device = await UpdateDeviceSettings({ theme: 'dark' })
        await createSingletonRows()
        expect(await GetUser()).toEqual(user)
        expect(await GetDeviceSettings()).toEqual(device)
        expect(await GetAllApplicationStatusOptions()).toHaveLength(DEFAULT_STATUS_OPTIONS.length)
    })

    it('writes the status options once for overlapping calls', async () => {
        await Promise.all([createSingletonRows(), createSingletonRows()])
        expect(await GetAllApplicationStatusOptions()).toHaveLength(DEFAULT_STATUS_OPTIONS.length)
    })

    it('makes a missing device row beside an existing user', async () => {
        await makeUser()
        await writableDb().delete(schema.deviceSettingsTable)
        await createSingletonRows()
        expect((await GetDeviceSettings()).id).toBe(schema.DEVICE_SETTINGS_ID)
    })
})

describe('UpdateUser', () => {
    it('moves the sync version and keeps it out of what it returns', async () => {
        const user = await freshUser()
        const before = await versionOf(schema.userTable, schema.USER_ID)
        const updated = await UpdateUser({ firstName: 'Ada' })
        expect((await versionOf(schema.userTable, schema.USER_ID)) > before).toBe(true)
        expect(updated).not.toHaveProperty('version')
        expect(user).not.toHaveProperty('version')
    })

    it('round-trips every setting', async () => {
        await createSingletonRows()
        const accepted = new Date('2026-09-01T12:00:00.000Z')
        const updated = await UpdateUser({
            firstName: 'Ada',
            lastName: 'Lovelace',
            email: 'ada@example.com',
            acceptedTosTimeStamp: accepted,
            onboardingCompletedAt: accepted,
            ghostedAfterDays: null,
            applicationGoalCount: null,
            applicationGoalPeriod: 'week',
            autoCompleteStatuses: false,
        })

        expect(updated).toMatchObject({
            firstName: 'Ada',
            acceptedTosTimeStamp: accepted,
            onboardingCompletedAt: accepted,
            ghostedAfterDays: null,
            applicationGoalCount: null,
            applicationGoalPeriod: 'week',
            autoCompleteStatuses: false,
        })
        expect(updated.objectUpdated).toBeInstanceOf(Date)
        expect(await GetUser()).toEqual(updated)
    })

    it.each([
        ['zero ghost days', { ghostedAfterDays: 0 }],
        ['negative ghost days', { ghostedAfterDays: -5 }],
        ['fractional ghost days', { ghostedAfterDays: 1.5 }],
        ['ghost days over the max', { ghostedAfterDays: 366 }],
        ['ghost days as text', { ghostedAfterDays: '30' as never }],
        ['a zero goal', { applicationGoalCount: 0 }],
        ['a fractional goal', { applicationGoalCount: 2.5 }],
        ['a goal over the max', { applicationGoalCount: 1000 }],
        ['an unknown goal period', { applicationGoalPeriod: 'year' as never }],
        ['a zero pay target', { targetAnnualPay: 0 }],
        ['a fractional pay target', { targetAnnualPay: 1.5 }],
        ['a pay target as text', { targetAnnualPay: '150000' as never }],
        ['a lowercase currency', { currency: 'usd' }],
        ['a currency that is not a code', { currency: 'Dollars' }],
        ['an unknown calendar', { calendarTarget: 'icloud' as never }],
        ['a custom link that is not http', { calendarCustomLink: 'file:///tmp/{title}' }],
        [
            'a custom link with an unknown placeholder',
            { calendarCustomLink: 'https://x.example/{when}' },
        ],
    ])('rejects %s and writes nothing', async (_name, patch) => {
        const user = await freshUser()
        await expect(UpdateUser({ firstName: 'Ada', ...patch })).rejects.toThrow(AppError)
        expect(await GetUser()).toEqual(user)
    })

    it('accepts the bounds of each setting', async () => {
        await createSingletonRows()
        const updated = await UpdateUser({
            ghostedAfterDays: 365,
            applicationGoalCount: 1,
            applicationGoalPeriod: 'month',
            targetAnnualPay: 1,
            currency: 'EUR',
        })
        expect(updated).toMatchObject({
            ghostedAfterDays: 365,
            applicationGoalCount: 1,
            applicationGoalPeriod: 'month',
            targetAnnualPay: 1,
            currency: 'EUR',
        })
    })

    it('saves the calendar target and a trimmed custom link, and clears a blank one', async () => {
        await createSingletonRows()
        const updated = await UpdateUser({
            calendarTarget: 'custom',
            calendarCustomLink: '  https://cal.example/new?t={title}  ',
        })
        expect(updated).toMatchObject({
            calendarTarget: 'custom',
            calendarCustomLink: 'https://cal.example/new?t={title}',
        })
        expect((await UpdateUser({ calendarCustomLink: '  ' })).calendarCustomLink).toBeNull()
    })

    it('does not let a payload move objectCreated', async () => {
        await createSingletonRows()
        const before = await rawRow(schema.userTable, schema.USER_ID)
        await UpdateUser({ objectCreated: new Date(0) } as UserPatch)
        expect((await rawRow(schema.userTable, schema.USER_ID))?.objectCreated).toBe(
            before?.objectCreated,
        )
    })

    it('stores hidden profile links deduped, known only, in display order', async () => {
        await createSingletonRows()
        const bad = ['x', 'myspace', 'facebook', 'x'] as unknown as User['hiddenProfileLinks']
        const updated = await UpdateUser({ hiddenProfileLinks: bad })
        expect(updated.hiddenProfileLinks).toEqual(['x', 'facebook'])
        expect((await GetUser())?.hiddenProfileLinks).toEqual(['x', 'facebook'])
    })

    it.each([null, {}, 'x', [3]])(
        'refuses hidden profile links of %j',
        async (hiddenProfileLinks) => {
            await createSingletonRows()
            const bad = { hiddenProfileLinks } as unknown as UserPatch
            await expect(UpdateUser(bad)).rejects.toThrow(AppError)
        },
    )

    it('starts with every resume check on, at the default limits', async () => {
        const user = await freshUser()
        expect(user.resumeValidation).toEqual({ disabled: [], maxPages: 1, maxFileSizeKb: 1024 })
    })

    it('stores the resume checks, known ids only, in list order', async () => {
        await createSingletonRows()
        const checks = { hidden: false, spelling: false, pages: false, dates: true }
        const resumeValidation = resumeValidationPatch({ checks, maxPages: 2, maxFileSizeKb: 500 })
        const updated = await UpdateUser({ resumeValidation })
        const stored = { disabled: ['pages', 'hidden'], maxPages: 2, maxFileSizeKb: 500 }
        expect(updated.resumeValidation).toEqual(stored)
        expect((await GetUser())?.resumeValidation).toEqual(stored)
    })

    it.each([
        null,
        'x',
        [],
        { maxPages: 0 },
        { maxPages: 21 },
        { maxPages: 1.5 },
        { maxFileSizeKb: 0 },
        { maxFileSizeKb: 51201 },
    ])('refuses resume checks of %j', async (resumeValidation) => {
        const user = await freshUser()
        const bad = { resumeValidation } as unknown as UserPatch
        await expect(UpdateUser(bad)).rejects.toThrow(AppError)
        expect((await GetUser())?.resumeValidation).toEqual(user.resumeValidation)
    })

    it('starts with no AI prompt notes or own prompts', async () => {
        expect((await freshUser()).aiPrompts).toEqual({})
    })

    it('stores AI prompt notes and own prompts, unknown tasks dropped', async () => {
        await createSingletonRows()
        const aiPrompts = {
            'listing-parse': { notes: 'Use null for "competitive".', custom: false, parts: {} },
            'company-research': {
                notes: '',
                custom: true,
                parts: { 'system.md': { text: 'Mine.', base: 'App.' } },
            },
            nope: { notes: 'x', custom: false, parts: {} },
        } as unknown as User['aiPrompts']
        const updated = await UpdateUser({ aiPrompts: asColumnPatch(aiPrompts) })
        const { nope: _dropped, ...stored } = aiPrompts as Record<string, unknown>
        expect(updated.aiPrompts).toEqual(stored)
        expect((await GetUser())?.aiPrompts).toEqual(stored)
    })

    it.each([
        ['not an object', []],
        ['notes over the limit', { 'listing-parse': { notes: 'x'.repeat(10_001) } }],
        ['a part with no base', { 'listing-parse': { parts: { 'system.md': { text: 'x' } } } }],
    ])('refuses AI prompts that are %s', async (_label, aiPrompts) => {
        await createSingletonRows()
        const bad = { aiPrompts } as unknown as UserPatch
        await expect(UpdateUser(bad)).rejects.toThrow(
            'AI prompt notes are limited to 10,000 characters and a prompt of your own to 100,000.',
        )
        expect((await GetUser())?.aiPrompts).toEqual({})
    })

    it('stores the profile trimmed, blanks as null, and links with no url dropped', async () => {
        await createSingletonRows()
        const updated = await UpdateUser({
            firstName: '  Ada ',
            email: ' ',
            phone: ' +44 20 7946 0958 ',
            location: 'London',
            links: [
                { label: ' GitHub ', url: ' github.com/ada ' },
                { label: 'Blank', url: '  ' },
                { label: '', url: 'ada.dev' },
            ],
        })
        expect(updated).toMatchObject({
            firstName: 'Ada',
            email: null,
            phone: '+44 20 7946 0958',
            location: 'London',
            links: [
                { label: 'GitHub', url: 'github.com/ada' },
                { label: '', url: 'ada.dev' },
            ],
        })
        expect(await GetUser()).toEqual(updated)
    })

    it.each([
        ['null', null],
        ['an object', {}],
        ['a label that is not text', [{ label: 1, url: 'a.com' }]],
        ['too many', Array.from({ length: 21 }, (_, i) => ({ label: '', url: `${i}.com` }))],
    ])('refuses links that are %s', async (_label, links) => {
        await createSingletonRows()
        const bad = { links } as unknown as UserPatch
        await expect(UpdateUser(bad)).rejects.toThrow(AppError)
    })

    it.each([
        ['an email that is not an address', { email: 'not an email' }],
        ['a link that is not a web address', { links: [{ label: 'Files', url: 'file:///etc' }] }],
    ])('refuses %s', async (_label, patch) => {
        await createSingletonRows()
        await expect(UpdateUser(patch)).rejects.toThrow(AppError)
    })

    it('throws an AppError before the user exists', async () => {
        await expect(UpdateUser({ firstName: 'Ada' })).rejects.toThrow(AppError)
    })
})

describe('GetDeviceSettings', () => {
    it('throws before startup made the row', async () => {
        await expect(GetDeviceSettings()).rejects.toThrow('device settings row missing')
    })

    it('reads the row startup made, with the column defaults', async () => {
        const device = await freshDevice()
        expect(device).toMatchObject({
            id: schema.DEVICE_SETTINGS_ID,
            telemetryEnabled: false,
            updateChecksEnabled: true,
            aiFeaturesEnabled: false,
            aiProvider: 'claude',
            aiModel: null,
            aiEffort: 'low',
            listingAiModel: null,
            researchAiModel: null,
            researchAiEffort: 'low',
            interviewAiModel: null,
            interviewAiEffort: 'low',
            resumeAiModel: null,
            resumeAiEffort: 'medium',
            resumeAiReview: true,
            localAiUrl: null,
            localAiContextTokens: 32_768,
            localAiStallMinutes: 3,
            theme: null,
            activeJobSearchId: null,
            keyboardShortcuts: {},
            resumeFolder: null,
            otherResumeFolders: [],
        })
    })
})

describe('UpdateDeviceSettings', () => {
    it('turns sending on and off with the saved consent', async () => {
        const usage = { send: vi.fn().mockResolvedValue(undefined) }
        initTelemetry({ crash: null, usage })
        await createSingletonRows()
        await UpdateDeviceSettings({ telemetryEnabled: true })
        track('pro or con added', { side: 'pro' })
        await UpdateDeviceSettings({ telemetryEnabled: false })
        track('pro or con added', { side: 'pro' })
        expect(usage.send).toHaveBeenCalledOnce()
    })

    it('round-trips every setting', async () => {
        await createSingletonRows()
        const updated = await UpdateDeviceSettings({
            telemetryEnabled: true,
            aiFeaturesEnabled: true,
            aiModel: 'opus',
            aiEffort: 'high',
            listingAiModel: 'sonnet',
            researchAiModel: 'haiku',
            researchAiEffort: 'medium',
            interviewAiModel: 'haiku',
            interviewAiEffort: 'high',
            resumeAiModel: 'haiku',
            resumeAiEffort: 'max',
            resumeAiReview: false,
            localAiUrl: 'http://127.0.0.1:1234',
            localAiContextTokens: 65_536,
            localAiStallMinutes: 10,
            theme: 'dark',
        })
        expect(updated).toMatchObject({
            telemetryEnabled: true,
            aiFeaturesEnabled: true,
            aiProvider: 'claude',
            aiModel: 'opus',
            aiEffort: 'high',
            listingAiModel: 'sonnet',
            researchAiModel: 'haiku',
            researchAiEffort: 'medium',
            interviewAiModel: 'haiku',
            interviewAiEffort: 'high',
            resumeAiModel: 'haiku',
            resumeAiEffort: 'max',
            resumeAiReview: false,
            localAiUrl: 'http://127.0.0.1:1234',
            localAiContextTokens: 65_536,
            localAiStallMinutes: 10,
            theme: 'dark',
        })
        expect(updated.objectUpdated).toBeInstanceOf(Date)
        expect(await GetDeviceSettings()).toEqual(updated)
    })

    it('accepts a custom context size in whole K, up to 1024K', async () => {
        await createSingletonRows()
        expect(
            (await UpdateDeviceSettings({ localAiContextTokens: 204_800 })).localAiContextTokens,
        ).toBe(204_800)
        expect(
            (await UpdateDeviceSettings({ localAiContextTokens: 1_048_576 })).localAiContextTokens,
        ).toBe(1_048_576)
    })

    it('accepts the light theme and clearing it back to the OS setting', async () => {
        await createSingletonRows()
        const light = await UpdateDeviceSettings({ theme: 'light' })
        expect(light.theme).toBe('light')
        expect((await UpdateDeviceSettings({ theme: null })).theme).toBeNull()
    })

    it('rejects an unknown theme and writes nothing', async () => {
        const device = await freshDevice()
        const bad = { aiFeaturesEnabled: true, theme: 'sepia' as never }
        await expect(UpdateDeviceSettings(bad)).rejects.toThrow('Unknown theme.')
        expect(await GetDeviceSettings()).toEqual(device)
    })

    it.each([
        ['an unknown model', { aiModel: 'gpt-4' }, 'Unknown model.'],
        ['an unknown listing model', { listingAiModel: 'gpt-4' }, 'Unknown model.'],
        ['an unknown resume chat model', { resumeAiModel: 'gpt-4' }, 'Unknown model.'],
        ['an unknown provider', { aiProvider: 'skynet' }, 'Unknown AI provider.'],
        [
            'a local server off this machine',
            { localAiUrl: 'http://192.168.1.20:11434' },
            'Use a server on this computer, like http://localhost:11434.',
        ],
        [
            'a context size under 32K',
            { localAiContextTokens: 16_384 },
            'Use a whole number of K from 32K to 1024K.',
        ],
        [
            'a context size over 1024K',
            { localAiContextTokens: 1_049_600 },
            'Use a whole number of K from 32K to 1024K.',
        ],
        [
            'a context size in part K',
            { localAiContextTokens: 40_000 },
            'Use a whole number of K from 32K to 1024K.',
        ],
        [
            'a stall limit past 30 minutes',
            { localAiStallMinutes: 31 },
            'Use a whole number of minutes from 1 to 30.',
        ],
        [
            'a stall limit in part minutes',
            { localAiStallMinutes: 2.5 },
            'Use a whole number of minutes from 1 to 30.',
        ],
        ['an unknown thinking level', { aiEffort: 'extreme' as never }, 'Unknown thinking level.'],
        [
            'an unknown resume chat thinking level',
            { resumeAiEffort: 'extreme' as never },
            'Unknown thinking level.',
        ],
    ])('rejects %s and writes nothing', async (_name, patch, message) => {
        await createSingletonRows()
        await expect(UpdateDeviceSettings({ theme: 'dark', ...patch })).rejects.toThrow(message)
        expect(await GetDeviceSettings()).toMatchObject({
            theme: null,
            aiProvider: 'claude',
            aiModel: null,
            aiEffort: 'low',
            listingAiModel: null,
        })
    })

    it('keeps a stored model the provider no longer offers when other settings change', async () => {
        await makeUser({ aiModel: 'claude-retired-1', listingAiModel: 'claude-retired-2' })
        const updated = await UpdateDeviceSettings({ theme: 'dark' })
        expect(updated).toMatchObject({
            theme: 'dark',
            aiModel: 'claude-retired-1',
            listingAiModel: 'claude-retired-2',
        })
        await expect(UpdateDeviceSettings({ aiModel: 'claude-retired-3' })).rejects.toThrow(
            'Unknown model.',
        )
    })

    it('sets the active job search', async () => {
        await createSingletonRows()
        const search = await makeJobSearch()
        const updated = await UpdateDeviceSettings({ activeJobSearchId: search.id })
        expect(updated.activeJobSearchId).toBe(search.id)
    })

    it('refuses to point the active job search at a deleted one', async () => {
        await createSingletonRows()
        const dead = await makeJobSearch({ objectDeleted: isoDaysFromNow(-1) })
        await expect(UpdateDeviceSettings({ activeJobSearchId: dead.id })).rejects.toThrow(AppError)
    })

    it('still saves other settings once the active search has been deleted', async () => {
        const search = await makeJobSearch({ objectDeleted: isoDaysFromNow(0) })
        await makeUser({ activeJobSearchId: search.id })

        const updated = await UpdateDeviceSettings({ theme: 'dark', activeJobSearchId: search.id })
        expect(updated).toMatchObject({ theme: 'dark', activeJobSearchId: search.id })
    })

    it('stores keyboard shortcuts normalized', async () => {
        await createSingletonRows()
        const updated = await UpdateDeviceSettings({
            keyboardShortcuts: shortcutsPatch(
                {},
                {
                    'applications.add': 'Mod+K',
                    'tabs.next': null,
                    nope: 'Mod+Q',
                },
            ),
        })
        expect(updated.keyboardShortcuts).toEqual({
            'applications.add': 'Mod+K',
            'tabs.next': null,
        })
        expect((await GetDeviceSettings())?.keyboardShortcuts).toEqual(updated.keyboardShortcuts)
    })

    it.each([null, [], 'Mod+N', { set: { 'applications.add': 3 } }])(
        'refuses keyboard shortcuts of %j',
        async (keyboardShortcuts) => {
            await createSingletonRows()
            const bad = { keyboardShortcuts } as unknown as DeviceSettingsPatch
            await expect(UpdateDeviceSettings(bad)).rejects.toThrow(AppError)
        },
    )

    it('leaves the resume folders to the documents channels', async () => {
        await makeUser({ resumeFolder: '/home/ada/resumes', otherResumeFolders: '["/mnt/old"]' })
        const updated = await UpdateDeviceSettings({
            resumeFolder: '/tmp/elsewhere',
            otherResumeFolders: [],
        } as DeviceSettingsPatch)
        expect(updated).toMatchObject({
            resumeFolder: '/home/ada/resumes',
            otherResumeFolders: ['/mnt/old'],
        })
    })

    it('does not let a payload move objectCreated', async () => {
        await createSingletonRows()
        const before = await rawRow(schema.deviceSettingsTable, schema.DEVICE_SETTINGS_ID)
        await UpdateDeviceSettings({ objectCreated: new Date(0) } as DeviceSettingsPatch)
        expect(
            (await rawRow(schema.deviceSettingsTable, schema.DEVICE_SETTINGS_ID))?.objectCreated,
        ).toBe(before?.objectCreated)
    })

    it('throws an AppError before the row exists', async () => {
        await expect(UpdateDeviceSettings({ theme: 'dark' })).rejects.toThrow(AppError)
    })
})

describe('the user and device rows', () => {
    it('each write leaves the other row alone', async () => {
        await makeUser({ firstName: 'Ada', theme: 'dark', resumeFolder: '/home/ada/resumes' })
        const device = await GetDeviceSettings()

        await UpdateUser({ firstName: 'Grace' })
        expect(await GetDeviceSettings()).toEqual(device)

        await UpdateDeviceSettings({ theme: 'light' })
        expect((await GetUser())?.firstName).toBe('Grace')
    })
})

// sc-537: a window or the CLI sends only what it changes, so a write that lands
// between another client's read and its send survives.
describe('a patch', () => {
    // Every column but the patched ones and the timestamps main moves.
    const untouched = <T extends object>(row: T, patched: string[]) =>
        Object.fromEntries(
            Object.entries(row).filter(([key]) => !['objectUpdated', ...patched].includes(key)),
        )

    it('changes only the user columns it gives', async () => {
        await makeUser({ firstName: 'Ada', currency: 'EUR', ghostedAfterDays: 14 })
        const before = await GetUser()
        const after = await UpdateUser({ lastName: 'Lovelace', autoCompleteStatuses: false })
        expect(after).toMatchObject({ lastName: 'Lovelace', autoCompleteStatuses: false })
        expect(untouched(after, ['lastName', 'autoCompleteStatuses'])).toEqual(
            untouched(before, ['lastName', 'autoCompleteStatuses']),
        )
    })

    it('changes only the device columns it gives', async () => {
        await makeUser({ theme: 'dark', aiModel: 'opus', keyboardShortcuts: '{"tabs.next":null}' })
        const before = await GetDeviceSettings()
        const after = await UpdateDeviceSettings({ aiFeaturesEnabled: true })
        expect(after.aiFeaturesEnabled).toBe(true)
        expect(untouched(after, ['aiFeaturesEnabled'])).toEqual(
            untouched(before, ['aiFeaturesEnabled']),
        )
    })

    it('keeps a user write that landed after the sender read the row', async () => {
        await makeUser({ firstName: 'Ada' })
        const read = await GetUser()
        // Another window or the CLI, between the read and the send.
        await writableDb().update(schema.userTable).set({ firstName: 'Grace' })
        const saved = await UpdateUser({ journalNotes: `Notes for ${read.firstName}` })
        expect(saved).toMatchObject({ firstName: 'Grace', journalNotes: 'Notes for Ada' })
        expect(await GetUser()).toEqual(saved)
    })

    it('keeps a device write that landed after the sender read the row', async () => {
        await makeUser({ theme: 'light' })
        const read = await GetDeviceSettings()
        await writableDb().update(schema.deviceSettingsTable).set({ aiModel: 'opus' })
        const saved = await UpdateDeviceSettings({ theme: read.theme === 'light' ? 'dark' : null })
        expect(saved).toMatchObject({ aiModel: 'opus', theme: 'dark' })
    })

    it('keeps both of two writes sent at once to different columns', async () => {
        await createSingletonRows()
        await Promise.all([
            UpdateUser({ firstName: 'Ada' }),
            UpdateUser({ homeAddress: '1 Main St' }),
            UpdateDeviceSettings({ theme: 'dark' }),
            UpdateDeviceSettings({ telemetryEnabled: true }),
        ])
        expect(await GetUser()).toMatchObject({ firstName: 'Ada', homeAddress: '1 Main St' })
        expect(await GetDeviceSettings()).toMatchObject({ theme: 'dark', telemetryEnabled: true })
    })

    // sc-729: a JSON column's patch names keys, laid over the stored value inside the write.
    it('keeps a resume check written after the sender read the row', async () => {
        await makeUser()
        await GetUser()
        // The CLI's `check-page-count off`, between the window's read and its send.
        await writableDb()
            .update(schema.userTable)
            .set({ resumeValidation: JSON.stringify({ disabled: ['pages'] }) })
        const saved = await UpdateUser({
            resumeValidation: resumeValidationPatch({ checks: { hidden: false }, maxPages: 2 }),
        })
        expect(saved.resumeValidation).toEqual({
            disabled: ['pages', 'hidden'],
            maxPages: 2,
            maxFileSizeKb: 1024,
        })
    })

    it('keeps another AI prompt task, and other fields of the same one, written meanwhile', async () => {
        const part = { text: 'Mine.', base: 'App.' }
        await makeUser({
            aiPrompts: JSON.stringify({
                'listing-parse': { notes: 'Other window.', custom: false, parts: {} },
                'company-research': { notes: '', custom: true, parts: { 'system.md': part } },
            }),
        })
        const saved = await UpdateUser({
            aiPrompts: asColumnPatch({ 'company-research': { notes: 'Short.' } }),
        })
        expect(saved.aiPrompts).toEqual({
            'listing-parse': { notes: 'Other window.', custom: false, parts: {} },
            'company-research': { notes: 'Short.', custom: true, parts: { 'system.md': part } },
        })
    })

    it('keeps both of two writes sent at once to different keys of one column', async () => {
        await makeUser()
        await Promise.all([
            UpdateUser({ resumeValidation: resumeValidationPatch({ checks: { fonts: false } }) }),
            UpdateUser({ resumeValidation: resumeValidationPatch({ checks: { order: false } }) }),
            UpdateDeviceSettings({
                keyboardShortcuts: shortcutsPatch({}, { 'tabs.next': 'Mod+J' }),
            }),
            UpdateDeviceSettings({
                keyboardShortcuts: shortcutsPatch({}, { 'tabs.close': null }),
            }),
        ])
        expect((await GetUser()).resumeValidation.disabled).toEqual(['order', 'fonts'])
        expect((await GetDeviceSettings()).keyboardShortcuts).toEqual({
            'tabs.next': 'Mod+J',
            'tabs.close': null,
        })
    })

    it('drops an AI prompt task patched back to its defaults', async () => {
        await makeUser({
            aiPrompts: JSON.stringify({
                'listing-parse': { notes: 'x', custom: false, parts: {} },
            }),
        })
        const saved = await UpdateUser({
            aiPrompts: asColumnPatch({ 'listing-parse': { notes: '' } }),
        })
        expect(saved.aiPrompts).toEqual({})
    })

    it('keeps a shortcut written meanwhile, and resets only the ones named', async () => {
        await makeUser({
            keyboardShortcuts: JSON.stringify({ 'applications.add': 'Mod+K', 'tabs.next': null }),
        })
        const saved = await UpdateDeviceSettings({
            keyboardShortcuts: asColumnPatch({
                set: { 'tabs.previous': 'Mod+J' },
                reset: ['tabs.next'],
            }),
        })
        expect(saved.keyboardShortcuts).toEqual({
            'applications.add': 'Mod+K',
            'tabs.previous': 'Mod+J',
        })
    })

    it('checks the merged value, writing nothing when it is invalid', async () => {
        await createSingletonRows()
        const before = await GetUser()
        const noBase = { 'listing-parse': { parts: { 'system.md': { text: 'x' } } } }
        await expect(UpdateUser({ aiPrompts: noBase } as unknown as UserPatch)).rejects.toThrow(
            AppError,
        )
        await expect(
            UpdateUser({ resumeValidation: resumeValidationPatch({ maxPages: 99 }) }),
        ).rejects.toThrow(AppError)
        expect(await GetUser()).toEqual(before)
    })

    it('checks a new model against the provider already stored', async () => {
        await createSingletonRows()
        expect((await UpdateDeviceSettings({ aiModel: 'opus' })).aiModel).toBe('opus')
        await expect(UpdateDeviceSettings({ aiModel: 'gpt-4' })).rejects.toThrow('Unknown model.')
    })
})

describe('usage events', () => {
    // Saving a language moves main to it.
    afterEach(() => setLanguage(null))

    // Consent saved on, as UpdateDeviceSettings sets it from the row.
    const later = {
        telemetryEnabled: true,
        onboardingCompletedAt: new Date('2026-09-01T12:00:00.000Z').toISOString(),
    }

    it('sends nothing for an undo or redo, which still saves (sc-752)', async () => {
        await makeUser(later)
        const usage = recordUsage()
        const saved = await UpdateUser({ ghostedAfterDays: 31 }, true)
        expect(saved.ghostedAfterDays).toBe(31)
        expect(usage.named('setting changed')).toEqual([])
    })

    it('sends one setting changed per tracked setting the save moved, with its value as sent', async () => {
        await makeUser({ ...later, theme: 'light', aiProvider: 'claude', aiFeaturesEnabled: true })
        const usage = recordUsage()
        await UpdateDeviceSettings({
            theme: null,
            language: 'es-MX',
            aiProvider: 'codex',
            aiFeaturesEnabled: false,
            updateChecksEnabled: false,
            localAiStallMinutes: 5,
        })
        await UpdateUser({
            autoCompleteStatuses: false,
            saveEditsWithoutAsking: true,
            applicationGoalCount: 8,
            ghostedAfterDays: 31,
            firstName: 'Ada',
        })
        expect(usage.named('setting changed')).toEqual([
            { setting: 'ai-features', value: 'off', during: 'later', origin: 'app' },
            { setting: 'ai-provider', value: 'codex', during: 'later', origin: 'app' },
            { setting: 'theme', value: 'system', during: 'later', origin: 'app' },
            { setting: 'language', value: 'es-MX', during: 'later', origin: 'app' },
            { setting: 'auto-update', value: 'off', during: 'later', origin: 'app' },
            { setting: 'auto-complete', value: 'off', during: 'later', origin: 'app' },
            { setting: 'autosave', value: 'on', during: 'later', origin: 'app' },
            { setting: 'goal', value: '6-10', during: 'later', origin: 'app' },
            { setting: 'ghosting', value: '31+', during: 'later', origin: 'app' },
        ])
    })

    it('sends nothing for a save that leaves the tracked settings as they were', async () => {
        await makeUser({ ...later, theme: 'dark', autoCompleteStatuses: true })
        const usage = recordUsage()
        await UpdateDeviceSettings({ theme: 'dark', telemetryEnabled: true })
        await UpdateUser({ autoCompleteStatuses: true, firstName: 'Ada' })
        expect(usage.sent()).toEqual([])
    })

    it('sends a cleared goal as none and cleared ghosting as off', async () => {
        await makeUser({ ...later, applicationGoalCount: 3, ghostedAfterDays: 10 })
        const usage = recordUsage()
        await UpdateUser({ applicationGoalCount: null, ghostedAfterDays: null })
        expect(usage.named('setting changed').map((p) => [p.setting, p.value])).toEqual([
            ['goal', 'none'],
            ['ghosting', 'off'],
        ])
    })

    it('counts a change made before or in the save that finishes onboarding as onboarding', async () => {
        await makeUser({
            telemetryEnabled: true,
            onboardingCompletedAt: null,
            aiFeaturesEnabled: true,
        })
        const usage = recordUsage()
        await UpdateDeviceSettings({ theme: 'dark' })
        await UpdateUser({ autoCompleteStatuses: false, onboardingCompletedAt: new Date() })
        await UpdateUser({ saveEditsWithoutAsking: true })
        expect(usage.named('setting changed').map((p) => [p.setting, p.during])).toEqual([
            ['theme', 'onboarding'],
            ['auto-complete', 'onboarding'],
            ['autosave', 'later'],
        ])
    })

    it('sends onboarding finished once, with whether AI is on and the language shown', async () => {
        await makeUser({
            telemetryEnabled: true,
            onboardingCompletedAt: null,
            aiFeaturesEnabled: false,
        })
        const usage = recordUsage()
        await UpdateUser({ onboardingCompletedAt: new Date() })
        await UpdateUser({ onboardingCompletedAt: new Date() })
        expect(usage.named('onboarding finished')).toEqual([
            { ai: 'off', language: 'en', origin: 'app' },
        ])
    })

    it('sends a language picked before the terms only once onboarding finishes', async () => {
        await makeUser({ telemetryEnabled: false, onboardingCompletedAt: null })
        const usage = recordUsage()
        setTelemetryConsent(false)
        await UpdateDeviceSettings({ language: 'de' })
        expect(usage.sent()).toEqual([])
        await UpdateDeviceSettings({ telemetryEnabled: true })
        await UpdateUser({ onboardingCompletedAt: new Date() })
        expect(usage.named('setting changed')).toEqual([])
        expect(usage.named('onboarding finished')).toEqual([
            expect.objectContaining({ language: 'de' }),
        ])
    })

    it('counts a provider picked in the save that turns telemetry on', async () => {
        await makeUser({ ...later, telemetryEnabled: false, aiProvider: 'claude' })
        const usage = recordUsage()
        setTelemetryConsent(false)
        await UpdateDeviceSettings({ telemetryEnabled: true, aiProvider: 'codex' })
        expect(usage.named('setting changed')).toEqual([
            { setting: 'ai-provider', value: 'codex', during: 'later', origin: 'app' },
        ])
    })

    it('counts the save that turns telemetry on as use this month', async () => {
        await makeUser({ telemetryEnabled: false })
        const usage = recordUsage()
        setTelemetryConsent(false)
        initActiveMonth(path.join(testDir(), 'active-month.json'))
        await UpdateDeviceSettings({ theme: 'dark' })
        expect(usage.sent()).toEqual([])
        await UpdateDeviceSettings({ telemetryEnabled: true })
        expect(usage.named('active-this-month')).toEqual([{ origin: 'app' }])
    })

    it('sends nothing for a save that fails', async () => {
        await makeUser(later)
        const usage = recordUsage()
        await expect(UpdateDeviceSettings({ theme: 'dark', aiModel: 'gpt-4' })).rejects.toThrow()
        expect(usage.sent()).toEqual([])
    })
})
