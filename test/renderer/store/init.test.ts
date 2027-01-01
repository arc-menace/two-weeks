// Startup and the user row: what initStore loads and when it counts as done,
// and that the user and device stores refuse to read or write before it has
// loaded their rows. A half-initialised store that claims to be initialised would leave the
// app on empty pages with no error.
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UndoEntry } from '../../../src/composables/undo'
import type { AiProviderInfo } from '../../../src/shared/ai'
import { useUserStore } from '../../../src/store/user'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { useJobSearchStore } from '../../../src/store/jobSearches'
import { useSettingsStore } from '../../../src/store/settings'
import { useApplicationStore } from '../../../src/store/applications'
import { useCompanyStore } from '../../../src/store/companies'
import { useJournalStore } from '../../../src/store/journal'
import { useTabStore } from '../../../src/store/tabs'
import { useAppStore } from '../../../src/store/app'
import { fakeApi, type FakeApi, savedUserPatch } from '../helpers/api'
import {
    buildAiProvider,
    buildApplicationStatusOption,
    buildApplicationTracker,
    buildCompany,
    buildContact,
    buildJobListing,
    buildJobSearch,
    buildDeviceSettings,
    buildUser,
    buildWorkExperience,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let api: FakeApi
beforeEach(() => {
    api = fakeApi()
    // This suite loads the row itself.
    useUserStore().user = null
    // Background lookups run after init; echo the company back unchanged.
    const echo = (id: string) =>
        Promise.resolve(useCompanyStore().companies.find((c) => c.id === id)!)
    api.resolveCompanyLogo.mockImplementation(echo)
    api.resolveCompanyProfile.mockImplementation(echo)
})
afterEach(() => {
    vi.restoreAllMocks()
})

const LOAD_CALLS = [
    'getUser',
    'getDeviceSettings',
    'getAllJobSearches',
    'getAllCompanies',
    'getAllApplicationTrackers',
    'getAllApplicationStatusOptions',
    'getAllProConRules',
    'getAllWorkExperiences',
    'getAllContacts',
    'getJournalEntryTypes',
] as const

function stubEmptyLoads() {
    api.getUser.mockResolvedValue(buildUser())
    api.getDeviceSettings.mockResolvedValue(buildDeviceSettings())
    api.getAllJobSearches.mockResolvedValue([])
    api.getAllCompanies.mockResolvedValue([])
    api.getAllApplicationTrackers.mockResolvedValue([])
    api.getAllApplicationStatusOptions.mockResolvedValue([])
    api.getAllProConRules.mockResolvedValue([])
    api.getAllWorkExperiences.mockResolvedValue([])
    api.getAllContacts.mockResolvedValue([])
    api.getJournalEntryTypes.mockResolvedValue([])
    api.listAiProviders.mockResolvedValue([])
}

describe('a new store', () => {
    it('is empty and uninitialised', () => {
        const userStore = useUserStore()
        const applicationStore = useApplicationStore()
        const companyStore = useCompanyStore()
        const tabStore = useTabStore()
        const appStore = useAppStore()
        expect(appStore.initialized).toBe(false)
        expect(userStore.user).toBeNull()
        expect(companyStore.companies).toEqual([])
        expect(applicationStore.applicationTrackers).toEqual([])
        expect(tabStore.applicationTabs).toEqual({})
    })
})

describe('initStore', () => {
    it('loads the user and every collection into state', async () => {
        stubEmptyLoads()
        const user = buildUser()
        const device = buildDeviceSettings()
        const jobSearches = [buildJobSearch()]
        const companies = [buildCompany()]
        // The store joins a tracker's search and company from their own stores.
        const trackers = [
            buildApplicationTracker({
                jobSearchId: jobSearches[0].id,
                jobListing: buildJobListing({ company: companies[0] }),
            }),
        ]
        const options = [buildApplicationStatusOption()]
        const experiences = [buildWorkExperience()]
        const contacts = [buildContact()]
        api.getUser.mockResolvedValue(user)
        api.getDeviceSettings.mockResolvedValue(device)
        api.getAllJobSearches.mockResolvedValue(jobSearches)
        api.getAllCompanies.mockResolvedValue(companies)
        api.getAllApplicationTrackers.mockResolvedValue(trackers)
        api.getAllApplicationStatusOptions.mockResolvedValue(options)
        api.getAllWorkExperiences.mockResolvedValue(experiences)
        api.getAllContacts.mockResolvedValue(contacts)
        api.getJournalEntryTypes.mockResolvedValue(['project', 'shoutout'])

        const userStore = useUserStore()
        const jobSearchStore = useJobSearchStore()
        const settingsStore = useSettingsStore()
        const applicationStore = useApplicationStore()
        const companyStore = useCompanyStore()
        const journalStore = useJournalStore()
        const appStore = useAppStore()
        await appStore.initStore()

        expect(userStore.user).toEqual(user)
        expect(useDeviceSettingsStore().settings).toEqual(device)
        expect(jobSearchStore.jobSearches).toEqual(jobSearches)
        expect(companyStore.companies).toEqual(companies)
        expect(applicationStore.applicationTrackers).toEqual(trackers)
        expect(settingsStore.applicationStatusOptions).toEqual(options)
        expect(journalStore.workExperiences).toEqual(experiences)
        expect(journalStore.contacts).toEqual(contacts)
        expect(journalStore.journalEntryTypes).toEqual(['project', 'shoutout'])
        expect(appStore.initialized).toBe(true)
    })

    it('selects the first application tracker in the active job search', async () => {
        stubEmptyLoads()
        const old = buildJobSearch({
            startDate: new Date(2025, 0, 1),
            endDate: new Date(2025, 3, 1),
        })
        const active = buildJobSearch({ startDate: new Date(2026, 0, 1) })
        const trackers = [
            buildApplicationTracker({ jobSearchId: old.id }),
            buildApplicationTracker({ jobSearchId: active.id }),
            buildApplicationTracker({ jobSearchId: active.id }),
        ]
        api.getAllJobSearches.mockResolvedValue([old, active])
        api.getAllApplicationTrackers.mockResolvedValue(trackers)
        const tabStore = useTabStore()
        const appStore = useAppStore()
        await appStore.initStore()
        expect(tabStore.focusedApplicationTrackerId).toBe(trackers[1].id)
    })

    it('selects nothing when there are no application trackers', async () => {
        stubEmptyLoads()
        const tabStore = useTabStore()
        const appStore = useAppStore()
        await appStore.initStore()
        expect(tabStore.focusedApplicationTrackerId).toBeNull()
    })

    it('does not reload once initialised', async () => {
        stubEmptyLoads()
        const appStore = useAppStore()
        await appStore.initStore()
        vi.clearAllMocks()

        await appStore.initStore()

        for (const call of LOAD_CALLS) expect(api[call], call).not.toHaveBeenCalled()
    })

    describe.each(LOAD_CALLS)('when %s fails', (failing) => {
        it('rejects with the error and leaves the store untouched', async () => {
            stubEmptyLoads()
            api.getUser.mockResolvedValue(buildUser())
            api.getAllCompanies.mockResolvedValue([buildCompany()])
            api.getAllWorkExperiences.mockResolvedValue([buildWorkExperience()])
            api[failing].mockRejectedValue(new Error('db down'))
            const userStore = useUserStore()
            const companyStore = useCompanyStore()
            const journalStore = useJournalStore()
            const appStore = useAppStore()

            await expect(appStore.initStore()).rejects.toThrow('db down')
            await flushPromises()

            expect(appStore.initialized).toBe(false)
            expect(userStore.user).toBeNull()
            expect(companyStore.companies).toEqual([])
            expect(journalStore.workExperiences).toEqual([])
            expect(api.resolveCompanyLogo).not.toHaveBeenCalled()
        })

        it('can be retried once the call recovers', async () => {
            stubEmptyLoads()
            api[failing].mockRejectedValueOnce(new Error('db down'))
            const appStore = useAppStore()
            await expect(appStore.initStore()).rejects.toThrow()

            await appStore.initStore()

            expect(appStore.initialized).toBe(true)
        })
    })

    // Checked at startup, so the Companies page's Research tab doesn't pop in after it renders.
    describe('AI providers', () => {
        it('starts checking them without holding init when AI is on', async () => {
            stubEmptyLoads()
            api.listAiProviders.mockReturnValue(new Promise(() => {}))
            const appStore = useAppStore()

            await appStore.initStore()

            expect(appStore.initialized).toBe(true)
            expect(api.listAiProviders).toHaveBeenCalledOnce()
        })

        // Main runs every provider's CLI per check, and callers guard on a list still empty while one runs.
        it('checks started while one is running join it', async () => {
            let land: (providers: AiProviderInfo[]) => void = () => {}
            api.listAiProviders.mockReturnValue(
                new Promise<AiProviderInfo[]>((resolve) => (land = resolve)),
            )
            const deviceStore = useDeviceSettingsStore()

            const checks = [deviceStore.loadAiProviders(), deviceStore.loadAiProviders()]
            const provider = buildAiProvider()
            land([provider])
            await Promise.all(checks)

            expect(api.listAiProviders).toHaveBeenCalledOnce()
            expect(deviceStore.aiProviders).toEqual([provider])
        })

        it.each(['older', 'newer'])(
            'a fresh check answers for one already running, with the %s reply landing first',
            async (first) => {
                const lands: ((providers: AiProviderInfo[]) => void)[] = []
                api.listAiProviders.mockImplementation(
                    () => new Promise<AiProviderInfo[]>((resolve) => lands.push(resolve)),
                )
                const deviceStore = useDeviceSettingsStore()
                const before = buildAiProvider({ signedIn: false })
                const after = buildAiProvider({ signedIn: true })

                const older = deviceStore.loadAiProviders()
                const newer = deviceStore.loadAiProviders({ fresh: true })
                const joined = deviceStore.loadAiProviders()
                expect(lands).toHaveLength(2)
                const replies = [() => lands[0]([before]), () => lands[1]([after])]
                for (const land of first === 'older' ? replies : replies.reverse()) {
                    land()
                    await flushPromises()
                    expect(deviceStore.aiProviders).not.toEqual([before])
                }
                await Promise.all([older, newer, joined])

                expect(deviceStore.aiProviders).toEqual([after])
            },
        )

        it.each(['older', 'newer'])(
            'a fresh check answers for one already running when the %s one fails first',
            async (failing) => {
                const asks: PromiseWithResolvers<AiProviderInfo[]>[] = []
                api.listAiProviders.mockImplementation(() => {
                    asks.push(Promise.withResolvers<AiProviderInfo[]>())
                    return asks.at(-1)!.promise
                })
                const deviceStore = useDeviceSettingsStore()
                const provider = buildAiProvider()

                const checks = Promise.allSettled([
                    deviceStore.loadAiProviders(),
                    deviceStore.loadAiProviders({ fresh: true }),
                ])
                const [fails, lands] = failing === 'older' ? asks : asks.toReversed()
                fails.reject(new Error('no reply'))
                await flushPromises()
                lands.resolve([provider])

                const status = failing === 'older' ? 'fulfilled' : 'rejected'
                expect((await checks).map((c) => c.status)).toEqual([status, status])
                expect(deviceStore.aiProviders).toEqual(failing === 'older' ? [provider] : [])
            },
        )

        it('a check after one has landed, or failed, asks again', async () => {
            const provider = buildAiProvider()
            api.listAiProviders
                .mockRejectedValueOnce(new Error('no reply'))
                .mockResolvedValueOnce([])
                .mockResolvedValueOnce([provider])
            const deviceStore = useDeviceSettingsStore()

            await expect(deviceStore.loadAiProviders()).rejects.toThrow('no reply')
            await deviceStore.loadAiProviders()
            await deviceStore.loadAiProviders()

            expect(api.listAiProviders).toHaveBeenCalledTimes(3)
            expect(deviceStore.aiProviders).toEqual([provider])
        })

        it('leaves them unchecked when AI is off', async () => {
            stubEmptyLoads()
            api.getDeviceSettings.mockResolvedValue(
                buildDeviceSettings({ aiFeaturesEnabled: false }),
            )

            await useAppStore().initStore()

            expect(api.listAiProviders).not.toHaveBeenCalled()
        })
    })

    describe('logo lookups', () => {
        it('requests them after init for companies that need one', async () => {
            stubEmptyLoads()
            const needsLogo = buildCompany({ name: 'Needs' })
            const noUrl = buildCompany({ name: 'No url', url: null })
            api.getAllCompanies.mockResolvedValue([needsLogo, noUrl])
            api.resolveCompanyLogo.mockResolvedValue(needsLogo)
            const appStore = useAppStore()

            await appStore.initStore()
            await flushPromises()

            expect(api.resolveCompanyLogo).toHaveBeenCalledExactlyOnceWith(needsLogo.id)
        })

        it('does not hold init behind a lookup that never finishes', async () => {
            stubEmptyLoads()
            api.getAllCompanies.mockResolvedValue([buildCompany()])
            api.resolveCompanyLogo.mockReturnValue(new Promise(() => {}))
            const appStore = useAppStore()

            await appStore.initStore()

            expect(appStore.initialized).toBe(true)
        })

        it('still finishes init when a lookup fails', async () => {
            stubEmptyLoads()
            vi.spyOn(console, 'error').mockImplementation(() => {})
            api.getAllCompanies.mockResolvedValue([buildCompany()])
            api.resolveCompanyLogo.mockRejectedValue(new Error('offline'))
            const appStore = useAppStore()

            await appStore.initStore()
            await flushPromises()

            expect(appStore.initialized).toBe(true)
        })
    })
})

describe('autoCompleteStatuses', () => {
    it('throws when read before the user has loaded', () => {
        expect(() => useUserStore().autoCompleteStatuses).toThrow('before initStore()')
    })

    it.each([true, false])('follows the user setting (%s)', (value) => {
        const userStore = useUserStore()
        userStore.user = buildUser({ autoCompleteStatuses: value })
        expect(userStore.autoCompleteStatuses).toBe(value)
    })
})

describe('loadedUser', () => {
    it('is the row initStore() loaded', () => {
        const userStore = useUserStore()
        const user = buildUser()
        userStore.user = user
        expect(userStore.loadedUser).toEqual(user)
    })

    it('throws before initStore() has loaded the row', () => {
        expect(() => useUserStore().loadedUser).toThrow('before initStore()')
    })
})

describe('updateUser', () => {
    it('sends only the patch and stores the answer', async () => {
        const current = buildUser({ firstName: 'Ann', lastName: 'Lee' })
        const saved = { ...current, firstName: 'Anna' }
        api.updateUser.mockResolvedValue(saved)
        const userStore = useUserStore()
        userStore.user = current

        await expect(userStore.updateUser({ firstName: 'Anna' })).resolves.toEqual(saved)

        expect(api.updateUser.mock.calls.map(([patch]) => patch)).toEqual([{ firstName: 'Anna' }])
        expect(userStore.user).toEqual(saved)
    })

    it('rejects without a write before the user has loaded', async () => {
        await expect(useUserStore().updateUser({ firstName: 'Ann' })).rejects.toThrow(
            'before initStore()',
        )
        expect(api.updateUser).not.toHaveBeenCalled()
    })

    it('leaves the stored user alone when the update fails', async () => {
        const current = buildUser({ firstName: 'Ann' })
        api.updateUser.mockRejectedValue(new Error('db down'))
        const userStore = useUserStore()
        userStore.user = current

        await expect(userStore.updateUser({ firstName: 'Anna' })).rejects.toThrow('db down')
        expect(userStore.user?.firstName).toBe('Ann')
    })

    it('records nothing unless handed a recorder', async () => {
        api.updateUser.mockImplementation(savedUserPatch)
        const userStore = useUserStore()
        userStore.user = buildUser({ firstName: 'Ann' })
        const record = vi.fn()

        await userStore.updateUser({ firstName: 'Anna' })
        await userStore.updateUser({ lastName: 'Lee' }, record)

        expect(record).toHaveBeenCalledTimes(1)
    })

    // A later edit to another field must survive the undo.
    it('undoes and redoes only the patched fields, over the row as it is then', async () => {
        api.updateUser.mockImplementation(savedUserPatch)
        const userStore = useUserStore()
        userStore.user = buildUser({ firstName: 'Ann', lastName: 'Lee', journalNotes: null })
        const entries: UndoEntry[] = []

        await userStore.updateUser({ firstName: 'Anna', journalNotes: 'Hi' }, (e) =>
            entries.push(e),
        )
        await userStore.updateUser({ lastName: 'Li' })
        await expect(entries[0].undo()).resolves.toBe(true)
        expect(userStore.user).toMatchObject({
            firstName: 'Ann',
            lastName: 'Li',
            journalNotes: null,
        })
        await expect(entries[0].redo()).resolves.toBe(true)
        expect(userStore.user).toMatchObject({
            firstName: 'Anna',
            lastName: 'Li',
            journalNotes: 'Hi',
        })
        expect(entries).toHaveLength(1)
    })

    it('records nothing when the update fails', async () => {
        api.updateUser.mockRejectedValue(new Error('db down'))
        const userStore = useUserStore()
        userStore.user = buildUser()
        const record = vi.fn()

        await expect(userStore.updateUser({ firstName: 'Anna' }, record)).rejects.toThrow()
        expect(record).not.toHaveBeenCalled()
    })
})

describe('updateDeviceSettings', () => {
    it('sends only the patch and stores the answer', async () => {
        const current = buildDeviceSettings({ theme: null })
        const saved = { ...current, theme: 'dark' as const }
        api.updateDeviceSettings.mockResolvedValue(saved)
        const deviceStore = useDeviceSettingsStore()
        deviceStore.settings = current

        await expect(deviceStore.updateDeviceSettings({ theme: 'dark' })).resolves.toEqual(saved)

        expect(api.updateDeviceSettings).toHaveBeenCalledExactlyOnceWith({ theme: 'dark' })
        expect(api.updateUser).not.toHaveBeenCalled()
        expect(deviceStore.settings).toEqual(saved)
    })

    it('rejects without a write before the settings have loaded', async () => {
        await expect(
            useDeviceSettingsStore().updateDeviceSettings({ theme: 'dark' }),
        ).rejects.toThrow('before initStore()')
        expect(api.updateDeviceSettings).not.toHaveBeenCalled()
    })
})
