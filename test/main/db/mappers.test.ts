// What a read does with values the app would never write. A value past its column's
// CHECK (an enum outside its list, malformed JSON) throws, naming the row, rather than
// reading as a default; valid JSON of the wrong shape reads what it can.
import { describe, expect, it } from 'vitest'
import { GetApplicationQuestion } from '../../../src/main/handlers/applicationQuestionHandler'
import { GetCompany } from '../../../src/main/handlers/companyHandler'
import { GetCompanyLocation } from '../../../src/main/handlers/companyLocationHandler'
import { GetJournalEntry } from '../../../src/main/handlers/journalEntryHandler'
import { GetAllProConRules } from '../../../src/main/handlers/proConRuleHandler'
import { GetAllNavigatorFolders } from '../../../src/main/handlers/navigatorFolderHandler'
import { GetDeviceSettings, GetUser } from '../../../src/main/handlers/userHandler'
import {
    mapApplicationStatusOption,
    mapApplicationTrackerStatus,
    mapCompany,
    mapCompensationItem,
    mapDeviceSettings,
    mapJobListing,
    mapJobSearchActivity,
    mapJournalEntry,
    mapNavigatorFolder,
    mapProConRule,
    mapUser,
} from '../../../src/db/mappers'
import * as schema from '../../../src/db/schema'
import { setupTestDb } from '../helpers/db'
import {
    buildCompanyProfile,
    makeApplicationQuestion,
    makeApplicationStatusOption,
    makeApplicationTrackerStatus,
    makeCompany,
    makeCompanyLocation,
    makeCompensationItem,
    makeJobListing,
    makeJobSearchActivity,
    makeJournalEntry,
    makeNavigatorFolder,
    makeProConRule,
    makeUser,
    rawRow,
} from '../helpers/factories'

setupTestDb()

/** Text its json_valid CHECK refuses: a list cut off mid-entry. */
const MALFORMED = '[{"label": "Site"'

/** A row past its JSON column's CHECK, which a raw insert can't write, read by its mapper. */
function malformedJson<R extends { id: string }>(
    column: string,
    arrange: () => Promise<R>,
    map: (row: R) => unknown,
) {
    const field = column.slice(column.indexOf('.') + 1)
    return [
        column,
        async () => {
            const row = await arrange()
            return { id: row.id, read: () => map({ ...row, [field]: MALFORMED }) }
        },
    ] as const
}

const userRow = async () => {
    await makeUser()
    return (await rawRow(schema.userTable, schema.USER_ID))!
}

const deviceRow = async () => {
    await makeUser()
    return (await rawRow(schema.deviceSettingsTable, schema.DEVICE_SETTINGS_ID))!
}

describe('mappers', () => {
    it('read a fractional commute as not entered', async () => {
        const location = await makeCompanyLocation({ commuteMinutes: 2.5, commuteMiles: 1.5 })
        expect(await GetCompanyLocation(location.id)).toMatchObject({
            commuteMinutes: null,
            commuteMiles: null,
        })
    })

    it('read a character limit as stored', async () => {
        const row = await makeApplicationQuestion({ characterLimit: 250 })
        expect((await GetApplicationQuestion(row.id))?.question.characterLimit).toBe(250)
    })

    // Each stands for a row past its CHECK, which a raw insert can't write.
    it.each([
        ['an unknown thinking level', { aiEffort: 'extreme' }, 'deviceSettings.aiEffort'],
        ['an unknown theme', { theme: 'purple' }, 'deviceSettings.theme'],
    ])('throw on %s rather than reading a default', async (_label, values, column) => {
        await makeUser()
        const row = await rawRow(schema.deviceSettingsTable, schema.DEVICE_SETTINGS_ID)
        expect(() => mapDeviceSettings({ ...row!, ...values })).toThrow(
            `${column} of row ${schema.DEVICE_SETTINGS_ID} holds`,
        )
    })

    it.each([
        [
            'an unknown goal period',
            { applicationGoalPeriod: 'fortnight' },
            'user.applicationGoalPeriod',
        ],
        ['an unknown calendar target', { calendarTarget: 'icloud' }, 'user.calendarTarget'],
    ])('throw on %s rather than reading a default', async (_label, values, column) => {
        await makeUser()
        const row = await rawRow(schema.userTable, schema.USER_ID)
        expect(() => mapUser({ ...row!, ...values })).toThrow(
            `${column} of row ${schema.USER_ID} holds`,
        )
    })

    it('read no theme as following the system', async () => {
        await makeUser({ theme: null })
        expect((await GetDeviceSettings()).theme).toBeNull()
    })

    it('throw on an unknown status kind, on a step or a preset (sc-514)', async () => {
        const step = await makeApplicationTrackerStatus({ kind: 'interview' })
        expect(() => mapApplicationTrackerStatus({ ...step, kind: 'hired' })).toThrow(
            `applicationTrackerStatus.kind of row ${step.id} holds "hired"`,
        )
        const option = await makeApplicationStatusOption({ kind: 'interview' })
        expect(() => mapApplicationStatusOption({ ...option, kind: 'hired' })).toThrow(
            `applicationStatusOption.kind of row ${option.id} holds "hired"`,
        )
    })

    it('throw on an unknown contact method (sc-500)', async () => {
        const step = await makeApplicationTrackerStatus({ contactMethod: 'phone' })
        expect(() => mapApplicationTrackerStatus({ ...step, contactMethod: 'fax' })).toThrow(
            `applicationTrackerStatus.contactMethod of row ${step.id} holds "fax"`,
        )
    })

    it('throw on an unknown activity kind or contact method (sc-499)', async () => {
        const row = await makeJobSearchActivity({ contactMethod: 'email' })
        expect(() => mapJobSearchActivity({ ...row, kind: 'party' })).toThrow(
            `jobSearchActivity.kind of row ${row.id} holds "party"`,
        )
        expect(() => mapJobSearchActivity({ ...row, contactMethod: 'fax' })).toThrow(
            `jobSearchActivity.contactMethod of row ${row.id} holds "fax"`,
        )
    })

    it.each([
        malformedJson('user.links', userRow, mapUser),
        malformedJson('user.hiddenProfileLinks', userRow, mapUser),
        malformedJson('user.resumeValidation', userRow, mapUser),
        malformedJson('user.aiPrompts', userRow, mapUser),
        malformedJson('deviceSettings.keyboardShortcuts', deviceRow, mapDeviceSettings),
        malformedJson('deviceSettings.otherResumeFolders', deviceRow, mapDeviceSettings),
        malformedJson('company.profile', () => makeCompany(), mapCompany),
        malformedJson('company.research', () => makeCompany(), mapCompany),
        malformedJson(
            'compensationItem.details',
            () => makeCompensationItem(),
            mapCompensationItem,
        ),
        malformedJson(
            'jobListing.skills',
            async () => ({
                ...(await makeJobListing()),
                company: null,
                hirer: null,
                companyLocation: null,
            }),
            mapJobListing,
        ),
        malformedJson(
            'journalEntry.keyMetrics',
            async () => ({ ...(await makeJournalEntry()), tags: [] }),
            mapJournalEntry,
        ),
        malformedJson('navigatorFolder.documents', () => makeNavigatorFolder(), mapNavigatorFolder),
        malformedJson('proConRule.condition', () => makeProConRule(), mapProConRule),
    ])('throw on malformed JSON in %s, naming the row (sc-707)', async (column, arrange) => {
        const { id, read } = await arrange()
        expect(read).toThrow(`${column} of row ${id} holds malformed JSON`)
    })

    it.each([
        ['an array', '[]'],
        ['an object of numbers', JSON.stringify({ 'applications.add': 3 })],
    ])('read keyboard shortcuts that are %s as no overrides', async (_label, keyboardShortcuts) => {
        await makeUser({ keyboardShortcuts })
        expect((await GetDeviceSettings())?.keyboardShortcuts).toEqual({})
    })

    it('read keyboard shortcuts without unknown actions or unreadable bindings', async () => {
        await makeUser({
            keyboardShortcuts: JSON.stringify({
                'applications.add': 'Mod+K',
                'tabs.close': 'Mod+Banana',
                'removed.action': 'Mod+Q',
            }),
        })
        expect((await GetDeviceSettings())?.keyboardShortcuts).toEqual({
            'applications.add': 'Mod+K',
        })
    })

    it.each([
        ['an object', '{}'],
        ['a list of numbers', '[1, 2]'],
    ])('read hidden profile links that are %s as none', async (_label, hiddenProfileLinks) => {
        await makeUser({ hiddenProfileLinks })
        expect((await GetUser())?.hiddenProfileLinks).toEqual([])
    })

    it('read hidden profile links without unknown networks', async () => {
        await makeUser({ hiddenProfileLinks: JSON.stringify(['myspace', 'x']) })
        expect((await GetUser())?.hiddenProfileLinks).toEqual(['x'])
    })

    it.each([
        ['a list', '[]'],
        ['out of range', '{"maxPages": 0}'],
    ])('read resume checks that are %s as the defaults', async (_label, resumeValidation) => {
        await makeUser({ resumeValidation })
        expect((await GetUser())?.resumeValidation).toEqual({
            disabled: [],
            maxPages: 1,
            maxFileSizeKb: 1024,
        })
    })

    it.each([
        ['a list', '[]'],
        ['a task of the wrong shape', '{"listing-parse": {"custom": "yes"}}'],
    ])('read AI prompts that are %s as none', async (_label, aiPrompts) => {
        await makeUser({ aiPrompts })
        expect((await GetUser())?.aiPrompts).toEqual({})
    })

    it('read AI prompts with a bad task as the others alone', async () => {
        const good = { notes: 'Keep it short.', custom: false, parts: {} }
        await makeUser({
            aiPrompts: JSON.stringify({
                'listing-parse': { custom: 'yes' },
                'resume-import': good,
            }),
        })
        expect((await GetUser())?.aiPrompts).toEqual({ 'resume-import': good })
    })

    it('read resume checks without unknown ids, missing limits as the defaults', async () => {
        await makeUser({ resumeValidation: JSON.stringify({ disabled: ['spelling', 'order'] }) })
        expect((await GetUser())?.resumeValidation).toEqual({
            disabled: ['order'],
            maxPages: 1,
            maxFileSizeKb: 1024,
        })
    })

    it.each([
        ['not a list', '{"a": "/x"}', []],
        ['mixed', JSON.stringify(['/abs/a', 'relative', 3, '/abs/b']), ['/abs/a', '/abs/b']],
    ])(
        'read other resume folders that are %s as absolute paths only (sc-372)',
        async (_label, otherResumeFolders, expected) => {
            await makeUser({ otherResumeFolders })
            expect((await GetDeviceSettings())?.otherResumeFolders).toEqual(expected)
        },
    )

    it('throw on an unknown logo source', async () => {
        const company = await makeCompany()
        expect(() => mapCompany({ ...company, logoSource: 'scraped-by-hand' })).toThrow(
            `company.logoSource of row ${company.id} holds "scraped-by-hand"`,
        )
    })

    it.each([
        ['another version', JSON.stringify({ ...buildCompanyProfile(), version: 0 })],
        ['missing its sources', JSON.stringify({ ...buildCompanyProfile(), sources: null })],
    ])('read a stored profile that is %s as null', async (_label, profile) => {
        const company = await makeCompany({ profile })
        expect((await GetCompany(company.id))?.profile).toBeNull()
    })

    it.each([
        ['the wrong shape', '{"a":1}'],
        ['a list of the wrong things', '[1,2,3]'],
    ])('read key metrics and links that are %s as empty', async (_label, json) => {
        const entry = await makeJournalEntry({ keyMetrics: json })
        await makeUser({ links: json })
        expect(await GetJournalEntry(entry.id)).toMatchObject({ tags: [], keyMetrics: [] })
        expect((await GetUser())?.links).toEqual([])
    })

    it.each([
        ['an unknown type', '{"type":"salaryIs","amount":5}'],
        ['missing its field', '{"type":"payAtLeast"}'],
    ])('read a rule condition that is %s as null', async (_label, condition) => {
        const row = await makeProConRule({ condition })
        const [rule] = await GetAllProConRules()
        expect(rule).toMatchObject({ id: row.id, condition: null })
    })

    it('parse stored timestamps into Dates', async () => {
        const company = await makeCompany({ logoFetchedAt: '2026-01-02T03:04:05.000Z' })
        const read = await GetCompany(company.id)
        expect(read?.logoFetchedAt).toEqual(new Date('2026-01-02T03:04:05.000Z'))
        expect(read?.objectCreated).toBeInstanceOf(Date)
        expect(read?.objectUpdated).toBeNull()
    })

    // Read as empty, the folder's next write would save the empty list over it (sc-508).
    it.each(['{}', '["other:x"]'])(
        'throw on a navigator folder list that is %s, naming the folder',
        async (documents) => {
            const folder = await makeNavigatorFolder({ documents })
            await expect(GetAllNavigatorFolders()).rejects.toThrow(
                `navigatorFolder.documents of row ${folder.id} is not a list of document keys`,
            )
        },
    )
})
