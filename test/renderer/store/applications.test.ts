// Application tracking: the status option list, job searches, job listings, the
// trackers that hold them, and the timeline steps. The toggle is the part with a
// trap: a click must write the opposite of what a step reads as, which is not
// always the opposite of what is stored.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApplicationTracker } from '../../../src/models'
import { emptyTabLayout, openTab, type TabLayout } from '../../../src/composables/tabLayout'
import { statusUpdateOf } from '../../../src/shared/applicationStatus'
import { jobListingUpdateOf } from '../../../src/shared/jobListing'
import { useUserStore } from '../../../src/store/user'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { useJobSearchStore } from '../../../src/store/jobSearches'
import { useSettingsStore } from '../../../src/store/settings'
import { useApplicationStore } from '../../../src/store/applications'
import { useCompanyStore } from '../../../src/store/companies'
import { useTabStore } from '../../../src/store/tabs'
import { newCompanyNamed } from '../../../src/shared/companyName'
import { fakeApi, type FakeApi } from '../helpers/api'
import {
    buildApplicationContact,
    buildApplicationDocument,
    buildApplicationProCon,
    buildApplicationStatusOption,
    buildApplicationTracker,
    buildApplicationTrackerStatus,
    buildCompany,
    buildCompensation,
    buildJobListing,
    buildJobSearch,
    buildDeviceSettings,
    buildUser,
    keyAt,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { seedApplicationTrackers } from '../helpers/applications'

usePiniaPerTest()

let api: FakeApi
beforeEach(() => {
    api = fakeApi()
})
afterEach(() => {
    vi.useRealTimers()
})

const NOW = new Date(2026, 5, 15, 12)
const DAY = 86_400_000
const past = new Date(NOW.getTime() - DAY)
const future = new Date(NOW.getTime() + DAY)

type Store = ReturnType<typeof useSettingsStore>

const layoutOf = (panes: string[][][], recent: string[]): TabLayout => ({
    panes,
    recent,
    preview: null,
})

describe('application status options', () => {
    const labels = (store: Store) => store.applicationStatusOptions.map((o) => o.status)

    it('create appends at the end and reloads the list', async () => {
        const existing = [
            buildApplicationStatusOption({ status: 'Applied', sortOrder: 'a0' }),
            buildApplicationStatusOption({ status: 'Interview', sortOrder: 'a1' }),
        ]
        const created = buildApplicationStatusOption({ status: 'Offer', sortOrder: 'a2' })
        api.createApplicationStatusOption.mockResolvedValue(created.id)
        api.getAllApplicationStatusOptions.mockResolvedValue([...existing, created])
        const settingsStore = useSettingsStore()
        settingsStore.applicationStatusOptions = existing

        const id = await settingsStore.createApplicationStatusOption({
            status: 'Offer',
            icon: null,
            color: null,
            kind: null,
        })

        expect(id).toBe(created.id)
        // No sortOrder: the handler appends it.
        expect(api.createApplicationStatusOption).toHaveBeenCalledExactlyOnceWith({
            status: 'Offer',
            icon: null,
            color: null,
            kind: null,
        })
        expect(labels(settingsStore)).toEqual(['Applied', 'Interview', 'Offer'])
    })

    it('update sends the option and shows the reloaded order', async () => {
        const [a, b] = [
            buildApplicationStatusOption({ status: 'A', sortOrder: 'a0' }),
            buildApplicationStatusOption({ status: 'B', sortOrder: 'a1' }),
        ]
        const renamed = { ...a, status: 'A2' }
        api.updateApplicationStatusOption.mockResolvedValue(renamed)
        api.getAllApplicationStatusOptions.mockResolvedValue([renamed, b])
        const settingsStore = useSettingsStore()
        settingsStore.applicationStatusOptions = [a, b]

        await settingsStore.updateApplicationStatusOption(renamed)

        expect(api.updateApplicationStatusOption).toHaveBeenCalledExactlyOnceWith(renamed)
        expect(labels(settingsStore)).toEqual(['A2', 'B'])
    })

    it('delete reloads the list without the option', async () => {
        const [a, b] = [buildApplicationStatusOption(), buildApplicationStatusOption()]
        api.getAllApplicationStatusOptions.mockResolvedValue([b])
        const settingsStore = useSettingsStore()
        settingsStore.applicationStatusOptions = [a, b]

        await settingsStore.deleteApplicationStatusOption(a.id)

        expect(api.deleteApplicationStatusOption).toHaveBeenCalledExactlyOnceWith(a.id)
        expect(settingsStore.applicationStatusOptions).toEqual([b])
    })

    it('reset replaces the list with the defaults the api returns', async () => {
        const defaults = [buildApplicationStatusOption({ status: 'Saved' })]
        api.resetApplicationStatusOptions.mockResolvedValue({ options: defaults, replaced: [] })
        const settingsStore = useSettingsStore()
        settingsStore.applicationStatusOptions = [
            buildApplicationStatusOption({ status: 'Custom' }),
        ]

        await settingsStore.resetApplicationStatusOptions()

        expect(settingsStore.applicationStatusOptions).toEqual(defaults)
    })

    const failing = {
        create: (s: Store) =>
            s.createApplicationStatusOption({ status: 'X', icon: null, color: null, kind: null }),
        update: (s: Store) => s.updateApplicationStatusOption(buildApplicationStatusOption()),
        delete: (s: Store) => s.deleteApplicationStatusOption('x'),
    }
    const failingMethod = {
        create: 'createApplicationStatusOption',
        update: 'updateApplicationStatusOption',
        delete: 'deleteApplicationStatusOption',
    } as const

    it.each(Object.keys(failing) as (keyof typeof failing)[])(
        '%s rejects, skips the reload and keeps the list when the api call fails',
        async (name) => {
            const existing = [buildApplicationStatusOption()]
            api[failingMethod[name]].mockRejectedValue(new Error('db down'))
            const settingsStore = useSettingsStore()
            settingsStore.applicationStatusOptions = existing

            await expect(failing[name](settingsStore)).rejects.toThrow('db down')

            expect(settingsStore.applicationStatusOptions).toEqual(existing)
            expect(api.getAllApplicationStatusOptions).not.toHaveBeenCalled()
        },
    )

    it('reset keeps the list when the api call fails', async () => {
        const existing = [buildApplicationStatusOption()]
        api.resetApplicationStatusOptions.mockRejectedValue(new Error('db down'))
        const settingsStore = useSettingsStore()
        settingsStore.applicationStatusOptions = existing

        await expect(settingsStore.resetApplicationStatusOptions()).rejects.toThrow('db down')

        expect(settingsStore.applicationStatusOptions).toEqual(existing)
    })

    it('create rejects and keeps the old list when the reload fails', async () => {
        const existing = [buildApplicationStatusOption()]
        api.createApplicationStatusOption.mockResolvedValue('id')
        api.getAllApplicationStatusOptions.mockRejectedValue(new Error('db down'))
        const settingsStore = useSettingsStore()
        settingsStore.applicationStatusOptions = existing

        await expect(
            settingsStore.createApplicationStatusOption({
                status: 'X',
                icon: null,
                color: null,
                kind: null,
            }),
        ).rejects.toThrow('db down')

        expect(settingsStore.applicationStatusOptions).toEqual(existing)
    })
})

describe('job searches', () => {
    it('create reloads the list, keeping the order the api returns', async () => {
        const older = buildJobSearch({ startDate: new Date(2026, 0, 1) })
        const newer = buildJobSearch({ startDate: new Date(2026, 5, 1) })
        api.createJobSearch.mockResolvedValue(newer.id)
        api.getAllJobSearches.mockResolvedValue([newer, older])
        const jobSearchStore = useJobSearchStore()
        jobSearchStore.jobSearches = [older]

        const input = { name: 'New', icon: null, startDate: newer.startDate, endDate: null }
        const id = await jobSearchStore.createJobSearch(input)

        expect(id).toBe(newer.id)
        expect(api.createJobSearch).toHaveBeenCalledExactlyOnceWith(input)
        expect(jobSearchStore.jobSearches.map((j) => j.id)).toEqual([newer.id, older.id])
    })

    it('create keeps the list when the api call fails', async () => {
        const existing = buildJobSearch()
        api.createJobSearch.mockRejectedValue(new Error('db down'))
        const jobSearchStore = useJobSearchStore()
        jobSearchStore.jobSearches = [existing]

        await expect(
            jobSearchStore.createJobSearch({
                name: 'New',
                icon: null,
                startDate: new Date(),
                endDate: null,
            }),
        ).rejects.toThrow('db down')

        expect(jobSearchStore.jobSearches).toEqual([existing])
        expect(api.getAllJobSearches).not.toHaveBeenCalled()
    })

    it('loadJobSearches replaces the list', async () => {
        const fresh = [buildJobSearch()]
        api.getAllJobSearches.mockResolvedValue(fresh)
        const jobSearchStore = useJobSearchStore()
        jobSearchStore.jobSearches = [buildJobSearch()]

        await jobSearchStore.loadJobSearches()

        expect(jobSearchStore.jobSearches).toEqual(fresh)
    })

    it('update swaps the saved search in place', async () => {
        const [first, edited, last] = [buildJobSearch(), buildJobSearch(), buildJobSearch()]
        const saved = { ...edited, name: 'Renamed', objectUpdated: new Date() }
        api.updateJobSearch.mockResolvedValue(saved)
        const jobSearchStore = useJobSearchStore()
        jobSearchStore.jobSearches = [first, edited, last]

        const result = await jobSearchStore.updateJobSearch({ ...edited, name: 'Renamed' })

        expect(result).toEqual(saved)
        expect(jobSearchStore.jobSearches).toEqual([first, saved, last])
    })

    it('update keeps the list when the api call fails', async () => {
        const existing = buildJobSearch()
        api.updateJobSearch.mockRejectedValue(new Error('db down'))
        const jobSearchStore = useJobSearchStore()
        jobSearchStore.jobSearches = [existing]

        await expect(
            jobSearchStore.updateJobSearch({ ...existing, name: 'Renamed' }),
        ).rejects.toThrow('db down')

        expect(jobSearchStore.jobSearches).toEqual([existing])
    })

    it('counts applications per search', () => {
        const [busy, quiet, empty] = [buildJobSearch(), buildJobSearch(), buildJobSearch()]
        const jobSearchStore = useJobSearchStore()
        const applicationStore = useApplicationStore()
        jobSearchStore.jobSearches = [busy, quiet, empty]
        seedApplicationTrackers([
            buildApplicationTracker({ jobSearchId: busy.id }),
            buildApplicationTracker({ jobSearchId: quiet.id }),
            buildApplicationTracker({ jobSearchId: busy.id }),
        ])

        expect(applicationStore.applicationCountByJobSearch).toEqual({
            [busy.id]: 2,
            [quiet.id]: 1,
        })
    })
})

describe('active job search', () => {
    const closed = buildJobSearch({
        startDate: new Date(2025, 0, 1),
        endDate: new Date(2025, 3, 1),
    })
    const older = buildJobSearch({ startDate: new Date(2026, 0, 1) })
    const newer = buildJobSearch({ startDate: new Date(2026, 5, 1) })

    it("is this machine's pick while it names a loaded search", () => {
        const deviceStore = useDeviceSettingsStore()
        const jobSearchStore = useJobSearchStore()
        jobSearchStore.jobSearches = [closed, older, newer]
        deviceStore.settings = buildDeviceSettings({ activeJobSearchId: older.id })
        expect(jobSearchStore.activeJobSearchId).toBe(older.id)
    })

    it('falls back to the newest open search when there is no pick', () => {
        const deviceStore = useDeviceSettingsStore()
        const jobSearchStore = useJobSearchStore()
        jobSearchStore.jobSearches = [newer, closed, older]
        deviceStore.settings = buildDeviceSettings({ activeJobSearchId: null })
        expect(jobSearchStore.activeJobSearchId).toBe(newer.id)
    })

    it('falls back when the pick names a search that is not loaded', () => {
        const deviceStore = useDeviceSettingsStore()
        const jobSearchStore = useJobSearchStore()
        jobSearchStore.jobSearches = [older, newer]
        deviceStore.settings = buildDeviceSettings({ activeJobSearchId: crypto.randomUUID() })
        expect(jobSearchStore.activeJobSearchId).toBe(newer.id)
    })

    it('falls back to the newest search when every search is closed', () => {
        const jobSearchStore = useJobSearchStore()
        const earlier = buildJobSearch({
            startDate: new Date(2024, 0, 1),
            endDate: new Date(2024, 3, 1),
        })
        jobSearchStore.jobSearches = [earlier, closed]
        expect(jobSearchStore.activeJobSearchId).toBe(closed.id)
    })

    it('is null with no searches', () => {
        const jobSearchStore = useJobSearchStore()
        expect(jobSearchStore.activeJobSearchId).toBeNull()
        expect(jobSearchStore.activeJobSearch).toBeNull()
    })

    it('activeJobSearch is the search the id resolves to, fallback included', () => {
        const deviceStore = useDeviceSettingsStore()
        const jobSearchStore = useJobSearchStore()
        jobSearchStore.jobSearches = [older, newer]
        deviceStore.settings = buildDeviceSettings({ activeJobSearchId: null })
        expect(jobSearchStore.activeJobSearch).toEqual(newer)
    })

    it('limits activeApplicationTrackers to the active search', () => {
        const jobSearchStore = useJobSearchStore()
        const applicationStore = useApplicationStore()
        jobSearchStore.jobSearches = [older, newer]
        const kept = buildApplicationTracker({ jobSearchId: newer.id })
        seedApplicationTrackers([buildApplicationTracker({ jobSearchId: older.id }), kept])
        expect(applicationStore.activeApplicationTrackers).toEqual([kept])
    })

    it('setActiveJobSearch saves the pick on the device settings', async () => {
        const device = buildDeviceSettings()
        const saved = { ...device, activeJobSearchId: older.id }
        api.updateDeviceSettings.mockResolvedValue(saved)
        const deviceStore = useDeviceSettingsStore()
        const jobSearchStore = useJobSearchStore()
        deviceStore.settings = device

        await jobSearchStore.setActiveJobSearch(older.id)

        expect(api.updateDeviceSettings).toHaveBeenCalledExactlyOnceWith({
            activeJobSearchId: older.id,
        })
        expect(deviceStore.settings).toEqual(saved)
    })

    it('setActiveJobSearch opens a search seen for the first time at its first application', async () => {
        const device = buildDeviceSettings({ activeJobSearchId: newer.id })
        api.updateDeviceSettings.mockResolvedValue({ ...device, activeJobSearchId: older.id })
        const deviceStore = useDeviceSettingsStore()
        const jobSearchStore = useJobSearchStore()
        const tabStore = useTabStore()
        deviceStore.settings = device
        jobSearchStore.jobSearches = [older, newer]
        const left = buildApplicationTracker({ jobSearchId: newer.id })
        const first = buildApplicationTracker({ jobSearchId: older.id })
        seedApplicationTrackers([left, first])
        tabStore.openApplicationTracker(left.id)

        await jobSearchStore.setActiveJobSearch(older.id)

        expect(tabStore.focusedApplicationTrackerId).toBe(first.id)
        expect(tabStore.applicationTabs[newer.id]?.recent).toEqual([left.id])
    })

    it('setActiveJobSearch restores the tabs the new search already has', async () => {
        const device = buildDeviceSettings({ activeJobSearchId: newer.id })
        api.updateDeviceSettings.mockResolvedValue({ ...device, activeJobSearchId: older.id })
        const deviceStore = useDeviceSettingsStore()
        const jobSearchStore = useJobSearchStore()
        const tabStore = useTabStore()
        deviceStore.settings = device
        jobSearchStore.jobSearches = [older, newer]
        const kept = buildApplicationTracker({ jobSearchId: older.id })
        seedApplicationTrackers([buildApplicationTracker({ jobSearchId: older.id }), kept])
        tabStore.applicationTabs = { [older.id]: openTab(emptyTabLayout(), kept.id, true) }

        await jobSearchStore.setActiveJobSearch(older.id)

        expect(tabStore.focusedApplicationTrackerId).toBe(kept.id)
    })
})

describe('new application', () => {
    const search = buildJobSearch()
    const listingInput = {
        jobTitle: 'Backend Engineer',
        companyId: null,
        hirerId: null,
        description: null,
        jobListingUrl: null,
        datePosted: null,
        employmentType: null,
        engagementType: null,
        contractLengthMonths: null,
        workplaceType: null,
        onsiteDaysPerWeek: null,
        location: null,
        travelPercent: null,
        seniority: null,
        companyLocationId: null,
        skills: [],
        compensationId: null,
    }

    it('create writes into the active search and appends the tracker, leaving the tabs', async () => {
        const listing = buildJobListing({ jobTitle: 'Backend Engineer' })
        const created = buildApplicationTracker({ jobSearchId: search.id, jobListing: listing })
        api.createApplication.mockResolvedValue(created.id)
        api.getApplicationTracker.mockResolvedValue(created)
        const jobSearchStore = useJobSearchStore()
        const applicationStore = useApplicationStore()
        const tabStore = useTabStore()
        const existing = buildApplicationTracker({ jobSearchId: search.id })
        jobSearchStore.jobSearches = [search]
        seedApplicationTrackers([existing])
        tabStore.openApplicationTracker(existing.id)

        const id = await applicationStore.createApplication(listingInput)

        expect(id).toBe(created.id)
        expect(api.createApplication).toHaveBeenCalledExactlyOnceWith({
            jobSearchId: search.id,
            jobListing: listingInput,
            compensation: null,
        })
        expect(applicationStore.applicationTrackers.map((t) => t.id)).toEqual([
            existing.id,
            created.id,
        ])
        expect(applicationStore.applicationTrackers.map((t) => t.jobListing)).toEqual([
            existing.jobListing,
            listing,
        ])
        expect(tabStore.tabLayout.recent).toEqual([existing.id])
    })

    it('create with a new company reads that company alone, so the trackers held stay as they were', async () => {
        const made = buildCompany({ name: 'Made Co' })
        const created = buildApplicationTracker({
            jobSearchId: search.id,
            jobListing: buildJobListing({ company: made }),
        })
        api.createApplication.mockResolvedValue(created.id)
        api.getApplicationTracker.mockResolvedValue(created)
        api.getCompany.mockResolvedValue(made)
        const applicationStore = useApplicationStore()
        useJobSearchStore().jobSearches = [search]
        const existing = buildApplicationTracker({
            jobSearchId: search.id,
            jobListing: buildJobListing({ company: buildCompany() }),
        })
        seedApplicationTrackers([existing])
        const shown = applicationStore.applicationTrackers[0]

        await applicationStore.createApplication(listingInput, null, {
            newCompany: newCompanyNamed('Made Co'),
        })

        expect(api.getCompany).toHaveBeenCalledExactlyOnceWith(made.id)
        expect(api.getAllCompanies).not.toHaveBeenCalled()
        expect(useCompanyStore().companies.map((c) => c.id)).toContain(made.id)
        expect(applicationStore.applicationTrackers[0]).toBe(shown)
        expect(applicationStore.applicationTrackers[1].jobListing.company?.name).toBe('Made Co')
    })

    it('create refuses without an active search', async () => {
        const applicationStore = useApplicationStore()

        await expect(applicationStore.createApplication(listingInput)).rejects.toThrow(
            /no active job search/,
        )

        expect(api.createApplication).not.toHaveBeenCalled()
    })

    it('create adds nothing when the api call fails', async () => {
        api.createApplication.mockRejectedValue(new Error('db down'))
        const jobSearchStore = useJobSearchStore()
        const applicationStore = useApplicationStore()
        jobSearchStore.jobSearches = [search]

        await expect(applicationStore.createApplication(listingInput)).rejects.toThrow('db down')

        expect(applicationStore.applicationTrackers).toEqual([])
        expect(applicationStore.applicationTrackers.map((t) => t.jobListing)).toEqual([])
    })

    it('delete removes the tracker and its listing and closes its tab', async () => {
        api.deleteApplicationTracker.mockResolvedValue(true)
        const applicationStore = useApplicationStore()
        const tabStore = useTabStore()
        const doomedListing = buildJobListing()
        const keptListing = buildJobListing()
        const doomed = buildApplicationTracker({ jobListing: doomedListing })
        const kept = buildApplicationTracker({ jobListing: keptListing })
        seedApplicationTrackers([doomed, kept])
        tabStore.applicationTabs = {
            s: openTab(openTab(emptyTabLayout(), kept.id, true), doomed.id),
        }

        await applicationStore.deleteApplicationTracker(doomed.id)

        expect(api.deleteApplicationTracker.mock.calls.map(([id]) => id)).toEqual([doomed.id])
        expect(applicationStore.applicationTrackers).toEqual([kept])
        expect(applicationStore.applicationTrackers.map((t) => t.jobListing)).toEqual([keptListing])
        expect(tabStore.applicationTabs.s?.recent).toEqual([kept.id])
    })

    it('setFavorite flips the store copy once the write lands', async () => {
        api.setApplicationTrackerFavorite.mockResolvedValue()
        const applicationStore = useApplicationStore()
        const tracker = buildApplicationTracker()
        seedApplicationTrackers([tracker])

        await applicationStore.setApplicationTrackerFavorite(tracker.id, true)

        expect(api.setApplicationTrackerFavorite).toHaveBeenCalledExactlyOnceWith(tracker.id, true)
        expect(applicationStore.applicationTrackers[0]?.favorite).toBe(true)
    })

    it('setFavorite leaves the store alone when the write fails', async () => {
        api.setApplicationTrackerFavorite.mockRejectedValue(new Error('nope'))
        const applicationStore = useApplicationStore()
        const tracker = buildApplicationTracker()
        seedApplicationTrackers([tracker])

        await expect(
            applicationStore.setApplicationTrackerFavorite(tracker.id, true),
        ).rejects.toThrow()
        expect(applicationStore.applicationTrackers[0]?.favorite).toBe(false)
    })
})

describe('listing descriptions (sc-474)', () => {
    const listing = buildJobListing({ id: 'listing', objectUpdated: new Date(2026, 9, 1) })
    const later = { ...listing, objectUpdated: new Date(2026, 9, 2) }

    beforeEach(() => {
        seedApplicationTrackers([buildApplicationTracker({ id: 't', jobListing: listing })])
    })

    it('is undefined until loaded, then the text read', async () => {
        const store = useApplicationStore()
        api.getJobListingDescription.mockResolvedValue('Build APIs.')
        expect(store.descriptionOf('listing')).toBeUndefined()
        await store.loadListingDescription('listing')
        expect(api.getJobListingDescription).toHaveBeenCalledExactlyOnceWith('listing')
        expect(store.descriptionOf('listing')).toBe('Build APIs.')
    })

    it('is read once for two loads at the same time, and not again once loaded', async () => {
        const store = useApplicationStore()
        api.getJobListingDescription.mockResolvedValue('Build APIs.')
        await Promise.all([
            store.loadListingDescription('listing'),
            store.loadListingDescription('listing'),
        ])
        await store.loadListingDescription('listing')
        expect(api.getJobListingDescription).toHaveBeenCalledOnce()
    })

    it('goes stale when the listing changes, and is read again', async () => {
        const store = useApplicationStore()
        api.getJobListingDescription.mockResolvedValue('Old.')
        await store.loadListingDescription('listing')
        store.placeApplicationTracker('t', { ...store.trackerById.get('t')!, jobListing: later })
        expect(store.descriptionOf('listing')).toBeUndefined()
        api.getJobListingDescription.mockResolvedValue('New.')
        await store.loadListingDescription('listing')
        expect(store.descriptionOf('listing')).toBe('New.')
    })

    it('drops a read that lands after the listing changed', async () => {
        const store = useApplicationStore()
        let land: (text: string) => void = () => {}
        api.getJobListingDescription.mockReturnValue(new Promise((resolve) => (land = resolve)))
        const loading = store.loadListingDescription('listing')
        store.placeApplicationTracker('t', { ...store.trackerById.get('t')!, jobListing: later })
        land('Either version.')
        await loading
        expect(store.descriptionOf('listing')).toBeUndefined()
    })

    it('is kept from a save that sent it, without a read', async () => {
        const store = useApplicationStore()
        api.updateJobListing.mockResolvedValue(later)
        await store.updateJobListing({ ...listing, description: 'Saved.' })
        expect(api.updateJobListing).toHaveBeenCalledWith(
            expect.objectContaining({ description: 'Saved.' }),
        )
        expect(store.descriptionOf('listing')).toBe('Saved.')
        expect(api.getJobListingDescription).not.toHaveBeenCalled()
    })

    it('is kept from a save with pay that sent it', async () => {
        const store = useApplicationStore()
        api.saveJobListingWithPay.mockResolvedValue({ owner: later, removedCompensationId: null })
        await store.updateJobListing({ ...listing, description: null }, null)
        expect(store.descriptionOf('listing')).toBeNull()
    })

    it('is left out of a save that was not given it', async () => {
        const store = useApplicationStore()
        api.updateJobListing.mockResolvedValue(later)
        await store.updateJobListing(listing)
        expect(api.updateJobListing.mock.calls[0][0]).not.toHaveProperty('description')
        expect(store.descriptionOf('listing')).toBeUndefined()
    })

    it('carries a loaded description over a save that left it out, without a read', async () => {
        const store = useApplicationStore()
        api.getJobListingDescription.mockResolvedValue('Kept.')
        await store.loadListingDescription('listing')
        api.updateJobListing.mockResolvedValue(later)
        await store.updateJobListing({ ...listing, jobTitle: 'Renamed' })
        expect(store.descriptionOf('listing')).toBe('Kept.')
        expect(api.getJobListingDescription).toHaveBeenCalledOnce()
    })
})

describe('job listings', () => {
    it('update swaps the listing in place and keeps the list order', async () => {
        const [a, b, c] = ['A', 'B', 'C'].map((jobTitle) => buildJobListing({ jobTitle }))
        const edited = { ...b, jobTitle: 'B2' }
        api.updateJobListing.mockResolvedValue(edited)
        const applicationStore = useApplicationStore()
        seedApplicationTrackers(
            [a, b, c].map((jobListing) => buildApplicationTracker({ jobListing })),
        )

        await applicationStore.updateJobListing(edited)

        expect(api.updateJobListing).toHaveBeenCalledExactlyOnceWith(jobListingUpdateOf(edited))
        expect(
            applicationStore.applicationTrackers.map((t) => t.jobListing).map((l) => l.jobTitle),
        ).toEqual(['A', 'B2', 'C'])
    })

    // IPC structured-clones its arguments, and a reactive proxy can't be cloned.
    it('update sends a payload IPC can clone when the listing comes from the store', async () => {
        const company = buildCompany()
        const listing = buildJobListing({ company, compensation: buildCompensation() })
        api.updateJobListing.mockResolvedValue(listing)
        const applicationStore = useApplicationStore()
        const companyStore = useCompanyStore()
        companyStore.companies = [company]
        seedApplicationTrackers([buildApplicationTracker({ jobListing: listing })])
        const fromStore = applicationStore.applicationTrackers[0].jobListing

        await applicationStore.updateJobListing({
            ...fromStore,
            jobTitle: 'Renamed',
            company: companyStore.companies[0],
        })

        expect(() => structuredClone(api.updateJobListing.mock.calls[0][0])).not.toThrow()
    })

    it('update refreshes the copy held by an application tracker', async () => {
        const listing = buildJobListing({ jobTitle: 'Old' })
        const status = buildApplicationTrackerStatus()
        const tracker = buildApplicationTracker({ jobListing: listing, statuses: [status] })
        const other = buildApplicationTracker({
            jobListing: buildJobListing({ jobTitle: 'Other' }),
        })
        const edited = { ...listing, jobTitle: 'New' }
        api.updateJobListing.mockResolvedValue(edited)
        const applicationStore = useApplicationStore()
        seedApplicationTrackers([tracker, other])

        await applicationStore.updateJobListing(edited)

        expect(applicationStore.applicationTrackers[0].jobListing?.jobTitle).toBe('New')
        expect(applicationStore.applicationTrackers[0].id).toBe(tracker.id)
        expect(applicationStore.applicationTrackers[0].statuses).toEqual([status])
        expect(applicationStore.applicationTrackers[1].jobListing?.jobTitle).toBe('Other')
    })

    it('update puts the listing back in the flat list when it was missing', async () => {
        const listing = buildJobListing({ jobTitle: 'Old' })
        const tracker = buildApplicationTracker({ jobListing: listing })
        api.updateJobListing.mockResolvedValue({ ...listing, jobTitle: 'New' })
        const applicationStore = useApplicationStore()
        seedApplicationTrackers([tracker])

        await applicationStore.updateJobListing(listing)

        expect(
            applicationStore.applicationTrackers.map((t) => t.jobListing).map((l) => l.jobTitle),
        ).toEqual(['New'])
        expect(applicationStore.applicationTrackers[0].jobListing?.jobTitle).toBe('New')
    })

    it('update does not add a listing it does not already hold', async () => {
        const known = buildJobListing()
        api.updateJobListing.mockResolvedValue(buildJobListing())
        const applicationStore = useApplicationStore()

        await applicationStore.updateJobListing(known)

        expect(applicationStore.listings).toEqual({})
    })

    it('update leaves everything alone when the api call fails', async () => {
        const listing = buildJobListing({ jobTitle: 'Old' })
        const tracker = buildApplicationTracker({ jobListing: listing })
        api.updateJobListing.mockRejectedValue(new Error('db down'))
        const applicationStore = useApplicationStore()
        seedApplicationTrackers([tracker])

        await expect(
            applicationStore.updateJobListing({ ...listing, jobTitle: 'New' }),
        ).rejects.toThrow('db down')

        expect(applicationStore.applicationTrackers.map((t) => t.jobListing)[0].jobTitle).toBe(
            'Old',
        )
        expect(applicationStore.applicationTrackers[0].jobListing?.jobTitle).toBe('Old')
    })

    describe('with pay', () => {
        const pay = {
            currency: 'USD',
            hoursPerWeek: null,
            notes: null,
            annualOverrideMin: null,
            annualOverrideMax: null,
            items: [],
        }

        it('leaves the package alone when pay is left out', async () => {
            const listing = buildJobListing({ compensation: buildCompensation() })
            api.updateJobListing.mockResolvedValue(listing)

            await useApplicationStore().updateJobListing(listing)

            expect(api.updateJobListing).toHaveBeenCalledExactlyOnceWith(
                jobListingUpdateOf(listing),
            )
            expect(api.saveJobListingWithPay).not.toHaveBeenCalled()
        })

        it('saves the listing and its pay in one call and places what was written', async () => {
            const listing = buildJobListing({ compensation: null })
            const written = { ...listing, compensation: buildCompensation({ id: 'pay-new' }) }
            api.saveJobListingWithPay.mockResolvedValue({
                owner: written,
                removedCompensationId: null,
            })
            const applicationStore = useApplicationStore()
            seedApplicationTrackers([buildApplicationTracker({ jobListing: listing })])

            await applicationStore.updateJobListing(listing, pay)

            expect(api.saveJobListingWithPay).toHaveBeenCalledExactlyOnceWith(
                jobListingUpdateOf(listing),
                pay,
            )
            expect(api.updateJobListing).not.toHaveBeenCalled()
            expect(api.createCompensation).not.toHaveBeenCalled()
            expect(api.updateCompensation).not.toHaveBeenCalled()
            expect(applicationStore.applicationTrackers[0].jobListing.compensation?.id).toBe(
                'pay-new',
            )
        })

        it('sends null to remove the pay and leaves the delete to the save', async () => {
            const listing = buildJobListing({ compensation: buildCompensation({ id: 'pay-1' }) })
            api.saveJobListingWithPay.mockResolvedValue({
                owner: { ...listing, compensation: null },
                removedCompensationId: 'pay-1',
            })

            await useApplicationStore().updateJobListing(listing, null)

            expect(api.saveJobListingWithPay).toHaveBeenCalledExactlyOnceWith(
                jobListingUpdateOf(listing),
                null,
            )
            expect(api.deleteCompensation).not.toHaveBeenCalled()
        })

        it('a failed save leaves the store and writes nothing else', async () => {
            const listing = buildJobListing({ compensation: buildCompensation({ id: 'pay-1' }) })
            const applicationStore = useApplicationStore()
            seedApplicationTrackers([buildApplicationTracker({ jobListing: listing })])
            api.saveJobListingWithPay.mockRejectedValue(new Error('company not found'))

            await expect(applicationStore.updateJobListing(listing, null)).rejects.toThrow(
                'company not found',
            )

            expect(applicationStore.applicationTrackers[0].jobListing.compensation?.id).toBe(
                'pay-1',
            )
            expect(api.deleteCompensation).not.toHaveBeenCalled()
            expect(api.createCompensation).not.toHaveBeenCalled()
        })
    })
})

describe('setApplicationTrackerStatusPay', () => {
    const pay = {
        currency: 'USD',
        hoursPerWeek: null,
        notes: null,
        annualOverrideMin: null,
        annualOverrideMax: null,
        items: [],
    }

    function storeWith(status: ReturnType<typeof buildApplicationTrackerStatus>) {
        const tracker = buildApplicationTracker({ statuses: [status] })
        const applicationStore = useApplicationStore()
        seedApplicationTrackers([tracker])
        return { store: applicationStore, tracker }
    }

    it('saves the step, its pay and the counter flag in one call', async () => {
        const status = buildApplicationTrackerStatus()
        const created = buildCompensation({ id: 'pay-new' })
        const { store, tracker } = storeWith(status)
        api.saveApplicationTrackerStatusWithPay.mockResolvedValue({
            owner: { ...status, compensation: created, compensationFromCompany: false },
            removedCompensationId: null,
        })

        await store.setApplicationTrackerStatusPay(tracker.id, status, pay, false)

        expect(api.saveApplicationTrackerStatusWithPay).toHaveBeenCalledExactlyOnceWith(
            statusUpdateOf({ ...status, compensationFromCompany: false }),
            pay,
        )
        expect(api.updateApplicationTrackerStatus).not.toHaveBeenCalled()
        expect(api.createCompensation).not.toHaveBeenCalled()
        expect(store.applicationTrackers[0].statuses[0].compensation?.id).toBe('pay-new')
    })

    it('a failed save leaves the store and writes nothing else', async () => {
        const status = buildApplicationTrackerStatus({
            compensation: buildCompensation({ id: 'pay-1' }),
        })
        const { store, tracker } = storeWith(status)
        api.saveApplicationTrackerStatusWithPay.mockRejectedValue(new Error('db down'))

        await expect(
            store.setApplicationTrackerStatusPay(tracker.id, status, null, true),
        ).rejects.toThrow('db down')

        expect(store.applicationTrackers[0].statuses[0].compensation?.id).toBe('pay-1')
        expect(api.deleteCompensation).not.toHaveBeenCalled()
    })
})

describe('application trackers', () => {
    it("opening and closing tabs changes only the active search's layout", () => {
        const jobSearchStore = useJobSearchStore()
        const tabStore = useTabStore()
        const search = buildJobSearch()
        jobSearchStore.jobSearches = [search]
        tabStore.applicationTabs = { other: openTab(emptyTabLayout(), 'x') }

        tabStore.openApplicationTracker('t1')
        expect(tabStore.focusedApplicationTrackerId).toBe('t1')

        tabStore.closeApplicationTab('t1')
        expect(tabStore.focusedApplicationTrackerId).toBeNull()
        expect(tabStore.applicationTabs.other?.recent).toEqual(['x'])
    })

    describe('revealApplicationTracker', () => {
        it('opens it in the leftmost pane, not the focused one', async () => {
            const jobSearchStore = useJobSearchStore()
            const tabStore = useTabStore()
            const search = buildJobSearch()
            jobSearchStore.jobSearches = [search]
            const tracker = buildApplicationTracker({ jobSearchId: search.id })
            seedApplicationTrackers([tracker])
            tabStore.applicationTabs = { [search.id]: layoutOf([[['a']], [['b']]], ['b', 'a']) }

            await tabStore.revealApplicationTracker(tracker.id)

            expect(tabStore.tabLayout.panes).toEqual([[['a', tracker.id]], [['b']]])
            expect(tabStore.focusedApplicationTrackerId).toBe(tracker.id)
        })

        it('switches to its job search first', async () => {
            const [active, other] = [buildJobSearch(), buildJobSearch()]
            const device = buildDeviceSettings({ activeJobSearchId: active.id })
            api.updateDeviceSettings.mockResolvedValue({ ...device, activeJobSearchId: other.id })
            const deviceStore = useDeviceSettingsStore()
            const jobSearchStore = useJobSearchStore()
            const tabStore = useTabStore()
            deviceStore.settings = device
            jobSearchStore.jobSearches = [active, other]
            const tracker = buildApplicationTracker({ jobSearchId: other.id })
            seedApplicationTrackers([tracker])

            await tabStore.revealApplicationTracker(tracker.id, true)

            expect(jobSearchStore.activeJobSearchId).toBe(other.id)
            expect(tabStore.focusedApplicationTrackerId).toBe(tracker.id)
            expect(tabStore.tabLayout.preview).toBeNull()
        })

        it('does nothing for a tracker it does not hold', async () => {
            const jobSearchStore = useJobSearchStore()
            const tabStore = useTabStore()
            jobSearchStore.jobSearches = [buildJobSearch()]

            await tabStore.revealApplicationTracker('missing')

            expect(tabStore.tabLayout.recent).toEqual([])
            expect(tabStore.requestedApplicationTrackerId).toBeNull()
            expect(api.updateDeviceSettings).not.toHaveBeenCalled()
        })

        // covers APPS-BOARD-9
        it('asks the page to show it, which a card click does not', async () => {
            const jobSearchStore = useJobSearchStore()
            const tabStore = useTabStore()
            const search = buildJobSearch()
            jobSearchStore.jobSearches = [search]
            const [first, second] = [
                buildApplicationTracker({ jobSearchId: search.id }),
                buildApplicationTracker({ jobSearchId: search.id }),
            ]
            seedApplicationTrackers([first, second])

            tabStore.openApplicationTracker(first.id)
            expect(tabStore.requestedApplicationTrackerId).toBeNull()

            // An undo's reveal, which can run on any page, asks nothing.
            await tabStore.revealApplicationTracker(first.id)
            expect(tabStore.requestedApplicationTrackerId).toBeNull()

            await tabStore.revealApplicationTracker(first.id, false, true)
            expect(tabStore.requestedApplicationTrackerId).toBe(first.id)

            tabStore.showApplicationTracker(second.id)
            expect(tabStore.requestedApplicationTrackerId).toBe(second.id)
            expect(tabStore.focusedApplicationTrackerId).toBe(second.id)
        })
    })

    describe('tabs', () => {
        const stored = () =>
            JSON.parse(localStorage.getItem('applicationTabs') ?? '{}') as Record<
                string,
                { recent: string[] }
            >

        it('saves every change to localStorage', () => {
            const jobSearchStore = useJobSearchStore()
            const tabStore = useTabStore()
            const search = buildJobSearch()
            jobSearchStore.jobSearches = [search]

            tabStore.openApplicationTracker('t1')
            expect(stored()[search.id]?.recent).toEqual(['t1'])

            tabStore.closeApplicationTab('t1')
            expect(stored()[search.id]?.recent).toEqual([])
        })

        it("loads each search's layout with only its own live trackers", () => {
            const deviceStore = useDeviceSettingsStore()
            const jobSearchStore = useJobSearchStore()
            const tabStore = useTabStore()
            const [mine, theirs] = [buildJobSearch(), buildJobSearch()]
            const kept = buildApplicationTracker({ jobSearchId: mine.id })
            const elsewhere = buildApplicationTracker({ jobSearchId: theirs.id })
            deviceStore.settings = buildDeviceSettings({ activeJobSearchId: mine.id })
            jobSearchStore.jobSearches = [mine, theirs]
            seedApplicationTrackers([kept, elsewhere])
            localStorage.setItem(
                'applicationTabs',
                JSON.stringify({
                    [mine.id]: { panes: [[[kept.id, elsewhere.id, 'deleted']]] },
                    'no-such-search': { panes: [[[kept.id]]] },
                }),
            )

            tabStore.loadTabLayouts()

            expect(Object.keys(tabStore.applicationTabs)).toEqual([mine.id])
            expect(tabStore.applicationTabs[mine.id]?.panes).toEqual([[[kept.id]]])
        })

        it('opens the first application of a search with no stored layout, as the preview', () => {
            const deviceStore = useDeviceSettingsStore()
            const jobSearchStore = useJobSearchStore()
            const tabStore = useTabStore()
            const search = buildJobSearch()
            const first = buildApplicationTracker({ jobSearchId: search.id })
            deviceStore.settings = buildDeviceSettings({ activeJobSearchId: search.id })
            jobSearchStore.jobSearches = [search]
            seedApplicationTrackers([first, buildApplicationTracker({ jobSearchId: search.id })])

            tabStore.loadTabLayouts()

            expect(tabStore.focusedApplicationTrackerId).toBe(first.id)
            expect(tabStore.tabLayout.preview).toBe(first.id)
        })

        it('leaves a search whose stored tabs were all closed empty', () => {
            const deviceStore = useDeviceSettingsStore()
            const jobSearchStore = useJobSearchStore()
            const tabStore = useTabStore()
            const search = buildJobSearch()
            deviceStore.settings = buildDeviceSettings({ activeJobSearchId: search.id })
            jobSearchStore.jobSearches = [search]
            seedApplicationTrackers([buildApplicationTracker({ jobSearchId: search.id })])
            localStorage.setItem('applicationTabs', JSON.stringify({ [search.id]: { panes: [] } }))

            tabStore.loadTabLayouts()

            expect(tabStore.focusedApplicationTrackerId).toBeNull()
        })

        it.each(['{oops', 'null', '5'])(
            'reads corrupt storage %j as a search never seen, opening its first application',
            (raw) => {
                const tabStore = useTabStore()
                const search = buildJobSearch()
                const first = buildApplicationTracker({ jobSearchId: search.id })
                useDeviceSettingsStore().settings = buildDeviceSettings({
                    activeJobSearchId: search.id,
                })
                useJobSearchStore().jobSearches = [search]
                seedApplicationTrackers([first])
                localStorage.setItem('applicationTabs', raw)

                tabStore.loadTabLayouts()

                expect(tabStore.tabLayout.preview).toBe(first.id)
            },
        )

        describe('an application deleted outside this window', () => {
            /** Two trackers open in tabs, `gone` no longer returned by the api. */
            function openTwo() {
                const search = buildJobSearch()
                const [kept, gone] = [
                    buildApplicationTracker({ jobSearchId: search.id }),
                    buildApplicationTracker({ jobSearchId: search.id }),
                ]
                useDeviceSettingsStore().settings = buildDeviceSettings({
                    activeJobSearchId: search.id,
                })
                useJobSearchStore().jobSearches = [search]
                seedApplicationTrackers([kept, gone])
                const tabStore = useTabStore()
                tabStore.openApplicationTracker(kept.id, true)
                tabStore.openApplicationTracker(gone.id, true)
                api.getApplicationTracker.mockImplementation((id) =>
                    Promise.resolve(id === kept.id ? kept : null),
                )
                api.getAllApplicationTrackers.mockResolvedValue([kept])
                return { search, kept, gone, tabStore }
            }

            it('loses its tab when the push names it, in storage too', async () => {
                const { search, kept, gone, tabStore } = openTwo()

                await useApplicationStore().applyChanges({ applicationTracker: [gone.id] })

                expect(tabStore.tabLayout.panes).toEqual([[[kept.id]]])
                expect(tabStore.focusedApplicationTrackerId).toBe(kept.id)
                expect(stored()[search.id]?.recent).toEqual([kept.id])
            })

            it('loses its tab when a large push re-reads every application', async () => {
                const { kept, gone, tabStore } = openTwo()
                const many = Array.from({ length: 50 }, (_, i) => `other-${i}`)

                await useApplicationStore().applyChanges({ applicationTracker: [gone.id, ...many] })

                expect(api.getAllApplicationTrackers).toHaveBeenCalled()
                expect(tabStore.tabLayout.panes).toEqual([[[kept.id]]])
            })

            it('leaves the tabs and storage alone when every tracker is still there', async () => {
                const { kept, tabStore } = openTwo()
                const before = tabStore.applicationTabs
                localStorage.clear()

                await useApplicationStore().applyChanges({ applicationTracker: [kept.id] })

                expect(tabStore.applicationTabs).toBe(before)
                expect(localStorage.getItem('applicationTabs')).toBeNull()
            })
        })

        it("closes a deleted application's tab in every search's layout", async () => {
            api.deleteApplicationTracker.mockResolvedValue(true)
            const applicationStore = useApplicationStore()
            const tabStore = useTabStore()
            const doomed = buildApplicationTracker()
            seedApplicationTrackers([doomed])
            tabStore.applicationTabs = {
                a: openTab(openTab(emptyTabLayout(), 'x', true), doomed.id),
                b: openTab(emptyTabLayout(), doomed.id),
            }

            await applicationStore.deleteApplicationTracker(doomed.id)

            expect(tabStore.applicationTabs.a?.recent).toEqual(['x'])
            expect(tabStore.applicationTabs.b?.recent).toEqual([])
            expect(stored().b?.recent).toEqual([])
        })

        describe('layout changes', () => {
            const other = layoutOf([[['x']]], ['x'])

            /** The active search holding `layout`, beside another search's tabs. */
            function tabsWith(layout: TabLayout) {
                const search = buildJobSearch()
                useJobSearchStore().jobSearches = [search]
                const tabStore = useTabStore()
                tabStore.applicationTabs = { [search.id]: layout, other }
                return { tabStore, search }
            }

            it('moving a group to a new pane splits it off, in the active search only', () => {
                const { tabStore, search } = tabsWith(layoutOf([[['a'], ['b']]], ['b', 'a']))

                tabStore.moveApplicationTabGroup({ pane: 0, group: 1 }, 1, 0)

                expect(tabStore.tabLayout.panes).toEqual([[['a']], [['b']]])
                expect(tabStore.applicationTabs.other).toEqual(other)
                expect(stored()[search.id]?.recent).toEqual(['b', 'a'])
            })

            it('moving a tab puts it where it was dropped and focuses it', () => {
                const { tabStore, search } = tabsWith(layoutOf([[['a', 'b']]], ['b', 'a']))

                tabStore.moveApplicationTab('a', { pane: 0, group: 1, index: 0 })

                expect(tabStore.tabLayout.panes).toEqual([[['b'], ['a']]])
                expect(tabStore.focusedApplicationTrackerId).toBe('a')
                expect(tabStore.applicationTabs.other).toEqual(other)
                expect(stored()[search.id]?.recent).toEqual(['a', 'b'])
            })

            it('a new group takes the tab out of its group', () => {
                const { tabStore } = tabsWith(layoutOf([[['a', 'b']]], ['b', 'a']))

                tabStore.createApplicationTabGroup('b')

                expect(tabStore.tabLayout.panes).toEqual([[['a'], ['b']]])
            })

            it('splitting right puts the tab in a pane of its own', () => {
                const { tabStore } = tabsWith(layoutOf([[['a', 'b']]], ['b', 'a']))

                tabStore.splitApplicationTabRight('b')

                expect(tabStore.tabLayout.panes).toEqual([[['a']], [['b']]])
            })

            it('unsplitting puts every group in one pane', () => {
                const { tabStore } = tabsWith(layoutOf([[['a']], [['b']]], ['b', 'a']))

                tabStore.unsplitApplicationTabPanes()

                expect(tabStore.tabLayout.panes).toEqual([[['a'], ['b']]])
            })

            it('focusing a tab saves it as the most recent, and the focused one writes nothing', () => {
                const { tabStore, search } = tabsWith(layoutOf([[['a', 'b']]], ['b', 'a']))

                tabStore.focusApplicationTab('a')
                expect(stored()[search.id]?.recent).toEqual(['a', 'b'])

                localStorage.clear()
                tabStore.focusApplicationTab('a')
                expect(localStorage.getItem('applicationTabs')).toBeNull()
            })

            it('a restore reopens no tab for an application whose delete closed none', () => {
                const layout = layoutOf([[['a']]], ['a'])
                const { tabStore, search } = tabsWith(layout)

                tabStore.reopenRestoredTracker('t', search.id)

                expect(tabStore.tabLayout).toEqual(layout)
            })
        })
    })

    describe('refreshApplicationTracker', () => {
        it('swaps in the re-read tracker at the same position', async () => {
            const [a, b, c] = [
                buildApplicationTracker(),
                buildApplicationTracker(),
                buildApplicationTracker(),
            ]
            const reread = { ...b, statuses: [buildApplicationTrackerStatus({ status: 'Offer' })] }
            api.getApplicationTracker.mockResolvedValue(reread)
            const applicationStore = useApplicationStore()
            seedApplicationTrackers([a, b, c])

            await applicationStore.refreshApplicationTracker(b.id)

            expect(api.getApplicationTracker).toHaveBeenCalledExactlyOnceWith(b.id)
            expect(applicationStore.applicationTrackers.map((t) => t.id)).toEqual([
                a.id,
                b.id,
                c.id,
            ])
            expect(applicationStore.applicationTrackers[1].statuses.map((s) => s.status)).toEqual([
                'Offer',
            ])
        })

        it('drops the tracker and its listing when the api no longer finds it', async () => {
            const tracker = buildApplicationTracker()
            api.getApplicationTracker.mockResolvedValue(null)
            const applicationStore = useApplicationStore()
            seedApplicationTrackers([tracker])

            await applicationStore.refreshApplicationTracker(tracker.id)

            expect(applicationStore.applicationTrackers).toEqual([])
            expect(applicationStore.applicationTrackers.map((t) => t.jobListing)).toEqual([])
        })

        it('adds a tracker it did not hold, with its listing', async () => {
            const held = buildApplicationTracker()
            const added = buildApplicationTracker({ jobSearchId: held.jobSearchId })
            api.getApplicationTracker.mockResolvedValue(added)
            const applicationStore = useApplicationStore()
            seedApplicationTrackers([held])

            await applicationStore.refreshApplicationTracker(added.id)

            expect(applicationStore.applicationTrackers.map((t) => t.id)).toEqual([
                held.id,
                added.id,
            ])
            expect(applicationStore.applicationTrackers.map((t) => t.jobListing)).toEqual([
                held.jobListing,
                added.jobListing,
            ])
        })

        it('keeps the copy it holds when the re-read matches', async () => {
            const tracker = buildApplicationTracker()
            api.getApplicationTracker.mockResolvedValue(structuredClone(tracker))
            const applicationStore = useApplicationStore()
            seedApplicationTrackers([tracker])
            const before = applicationStore.applicationTrackers[0]

            await applicationStore.refreshApplicationTracker(tracker.id)

            expect(applicationStore.applicationTrackers[0]).toBe(before)
        })

        it('rejects and keeps the tracker when the read fails', async () => {
            const tracker = buildApplicationTracker()
            api.getApplicationTracker.mockRejectedValue(new Error('db down'))
            const applicationStore = useApplicationStore()
            seedApplicationTrackers([tracker])

            await expect(applicationStore.refreshApplicationTracker(tracker.id)).rejects.toThrow(
                'db down',
            )

            expect(applicationStore.applicationTrackers).toEqual([tracker])
        })
    })

    describe('createApplicationTrackerStatus', () => {
        const input = (applicationTrackerId: string) => ({
            applicationTrackerId,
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
            kind: null,
            compensationId: null,
        })

        it('creates the step and re-reads its tracker', async () => {
            const tracker = buildApplicationTracker()
            const created = buildApplicationTrackerStatus({ status: 'Interview' })
            api.createApplicationTrackerStatus.mockResolvedValue(created.id)
            api.getApplicationTracker.mockResolvedValue({ ...tracker, statuses: [created] })
            const applicationStore = useApplicationStore()
            seedApplicationTrackers([tracker])

            const id = await applicationStore.createApplicationTrackerStatus(input(tracker.id))

            expect(id).toBe(created.id)
            expect(api.createApplicationTrackerStatus).toHaveBeenCalledExactlyOnceWith(
                input(tracker.id),
            )
            expect(applicationStore.applicationTrackers[0].statuses).toEqual([created])
        })

        it('does not re-read the tracker when the create fails', async () => {
            const tracker = buildApplicationTracker()
            api.createApplicationTrackerStatus.mockRejectedValue(new Error('db down'))
            const applicationStore = useApplicationStore()
            seedApplicationTrackers([tracker])

            await expect(
                applicationStore.createApplicationTrackerStatus(input(tracker.id)),
            ).rejects.toThrow('db down')

            expect(api.getApplicationTracker).not.toHaveBeenCalled()
            expect(applicationStore.applicationTrackers).toEqual([tracker])
        })
    })

    describe('updateApplicationTrackerStatus', () => {
        it('swaps the written row into its tracker without re-reading the tracker', async () => {
            const [first, second] = [
                buildApplicationTrackerStatus({ status: 'Applied' }),
                buildApplicationTrackerStatus({ status: 'Interview' }),
            ]
            const tracker = buildApplicationTracker({ statuses: [first, second] })
            const written = { ...first, status: 'Applied!' }
            api.updateApplicationTrackerStatus.mockResolvedValue(written)
            const applicationStore = useApplicationStore()
            seedApplicationTrackers([tracker])

            await expect(
                applicationStore.updateApplicationTrackerStatus(tracker.id, written),
            ).resolves.toEqual(written)

            expect(api.getApplicationTracker).not.toHaveBeenCalled()
            expect(applicationStore.applicationTrackers[0].statuses.map((s) => s.status)).toEqual([
                'Applied!',
                'Interview',
            ])
        })

        it('returns the written row when the tracker is not in the list', async () => {
            const status = buildApplicationTrackerStatus()
            api.updateApplicationTrackerStatus.mockResolvedValue(status)

            await expect(
                useApplicationStore().updateApplicationTrackerStatus('missing', status),
            ).resolves.toEqual(status)
        })

        it('does not add a step the tracker does not hold', async () => {
            const held = buildApplicationTrackerStatus()
            const tracker = buildApplicationTracker({ statuses: [held] })
            api.updateApplicationTrackerStatus.mockResolvedValue(buildApplicationTrackerStatus())
            const applicationStore = useApplicationStore()
            seedApplicationTrackers([tracker])

            await applicationStore.updateApplicationTrackerStatus(tracker.id, held)

            expect(applicationStore.applicationTrackers[0].statuses).toEqual([held])
        })

        it('sends a payload IPC can clone when the step comes from the store', async () => {
            const status = buildApplicationTrackerStatus({ compensation: buildCompensation() })
            api.updateApplicationTrackerStatus.mockResolvedValue(status)
            const applicationStore = useApplicationStore()
            seedApplicationTrackers([buildApplicationTracker({ statuses: [status] })])
            const fromStore = applicationStore.applicationTrackers[0].statuses[0]

            await applicationStore.updateApplicationTrackerStatus('t', {
                ...fromStore,
                title: 'Offer',
            })

            const sent = api.updateApplicationTrackerStatus.mock.calls[0][0]
            expect(() => structuredClone(sent)).not.toThrow()
            expect(sent.compensationId).toBe(status.compensation!.id)
        })

        it('leaves the step alone when the api call fails', async () => {
            const status = buildApplicationTrackerStatus({ status: 'Applied' })
            const tracker = buildApplicationTracker({ statuses: [status] })
            api.updateApplicationTrackerStatus.mockRejectedValue(new Error('db down'))
            const applicationStore = useApplicationStore()
            seedApplicationTrackers([tracker])

            await expect(
                applicationStore.updateApplicationTrackerStatus(tracker.id, {
                    ...status,
                    status: 'X',
                }),
            ).rejects.toThrow('db down')

            expect(applicationStore.applicationTrackers[0].statuses[0].status).toBe('Applied')
        })
    })
})

describe('offer-accepted celebration', () => {
    const accepted = (completed: boolean | null) =>
        buildApplicationTrackerStatus({ status: 'Offer Accepted', kind: 'accepted', completed })

    it('opens for a new done accepted step and stamps the tracker', async () => {
        const tracker = buildApplicationTracker()
        const created = accepted(true)
        api.createApplicationTrackerStatus.mockResolvedValue(created.id)
        api.getApplicationTracker.mockResolvedValue({ ...tracker, statuses: [created] })
        api.markApplicationTrackerCelebrated.mockResolvedValue()
        const applicationStore = useApplicationStore()
        seedApplicationTrackers([tracker])

        await applicationStore.createApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            status: 'Offer Accepted',
            title: null,
            eventDate: null,
            eventHasTime: false,
            durationMinutes: null,
            location: null,
            contactMethod: null,
            completed: true,
            icon: null,
            color: null,
            kind: 'accepted',
            compensationId: null,
        })

        expect(applicationStore.celebrating).toBe(tracker.id)
        expect(applicationStore.applicationTrackers[0].celebratedAt).toBeInstanceOf(Date)
        expect(api.markApplicationTrackerCelebrated).toHaveBeenCalledExactlyOnceWith(tracker.id)
    })

    it('opens when an accepted step is marked done', async () => {
        const step = accepted(false)
        const tracker = buildApplicationTracker({ statuses: [step] })
        api.updateApplicationTrackerStatus.mockResolvedValue({ ...step, completed: true })
        api.markApplicationTrackerCelebrated.mockResolvedValue()
        const applicationStore = useApplicationStore()
        seedApplicationTrackers([tracker])

        await applicationStore.updateApplicationTrackerStatus(tracker.id, {
            ...step,
            completed: true,
        })

        expect(applicationStore.celebrating).toBe(tracker.id)
    })

    it('stays shut for a tracker that already celebrated', async () => {
        const step = accepted(false)
        const tracker = buildApplicationTracker({ statuses: [step], celebratedAt: past })
        api.updateApplicationTrackerStatus.mockResolvedValue({ ...step, completed: true })
        const applicationStore = useApplicationStore()
        seedApplicationTrackers([tracker])

        await applicationStore.updateApplicationTrackerStatus(tracker.id, {
            ...step,
            completed: true,
        })

        expect(applicationStore.celebrating).toBeNull()
        expect(api.markApplicationTrackerCelebrated).not.toHaveBeenCalled()
    })

    it('stays shut on a later edit of a done accepted step', async () => {
        const step = accepted(true)
        const tracker = buildApplicationTracker({ statuses: [step] })
        api.updateApplicationTrackerStatus.mockResolvedValue({ ...step, title: 'New job' })
        const applicationStore = useApplicationStore()
        seedApplicationTrackers([tracker])

        await applicationStore.updateApplicationTrackerStatus(tracker.id, {
            ...step,
            title: 'New job',
        })

        expect(applicationStore.celebrating).toBeNull()
    })

    it('stays shut when a step comes back through undo', async () => {
        const step = accepted(true)
        const tracker = buildApplicationTracker()
        api.restoreApplicationTrackerStatus.mockResolvedValue(true)
        api.getApplicationTracker.mockResolvedValue({ ...tracker, statuses: [step] })
        const applicationStore = useApplicationStore()
        seedApplicationTrackers([tracker])

        await applicationStore.restoreApplicationTrackerStatus(tracker.id, step.id, null)

        expect(applicationStore.celebrating).toBeNull()
    })

    it('still saves the step when the stamp fails', async () => {
        const step = accepted(false)
        const tracker = buildApplicationTracker({ statuses: [step] })
        const written = { ...step, completed: true }
        api.updateApplicationTrackerStatus.mockResolvedValue(written)
        api.markApplicationTrackerCelebrated.mockRejectedValue(new Error('db down'))
        const error = vi.spyOn(console, 'error').mockImplementation(() => {})
        const applicationStore = useApplicationStore()
        seedApplicationTrackers([tracker])

        await expect(
            applicationStore.updateApplicationTrackerStatus(tracker.id, written),
        ).resolves.toEqual(written)
        await vi.waitFor(() => expect(error).toHaveBeenCalled())

        expect(applicationStore.applicationTrackers[0].statuses[0]).toEqual(written)
        expect(applicationStore.celebrating).toBe(tracker.id)
        error.mockRestore()
    })

    it('clears the local stamp when the stamp fails, so it can show again', async () => {
        const step = accepted(false)
        const tracker = buildApplicationTracker({ statuses: [step] })
        const written = { ...step, completed: true }
        api.updateApplicationTrackerStatus.mockResolvedValue(written)
        api.markApplicationTrackerCelebrated.mockRejectedValue(new Error('db down'))
        const error = vi.spyOn(console, 'error').mockImplementation(() => {})
        const applicationStore = useApplicationStore()
        seedApplicationTrackers([tracker])

        await applicationStore.updateApplicationTrackerStatus(tracker.id, written)
        await vi.waitFor(() => expect(error).toHaveBeenCalled())

        expect(applicationStore.applicationTrackers[0].celebratedAt).toBeNull()

        // Accepting again shows the dialog again, since nothing was recorded
        applicationStore.celebrating = null
        api.updateApplicationTrackerStatus.mockResolvedValue(step)
        await applicationStore.updateApplicationTrackerStatus(tracker.id, step)
        api.markApplicationTrackerCelebrated.mockResolvedValue()
        api.updateApplicationTrackerStatus.mockResolvedValue(written)
        await applicationStore.updateApplicationTrackerStatus(tracker.id, written)
        expect(applicationStore.celebrating).toBe(tracker.id)
        error.mockRestore()
    })
})

describe('toggleApplicationTrackerStatusComplete', () => {
    // [stored completed, auto-complete setting, event date, writes]
    const cases = [
        [null, true, past, false],
        [null, true, NOW, false],
        [null, true, future, true],
        [null, true, null, true],
        [null, false, past, true],
        [null, false, future, true],
        [null, false, null, true],
        [true, true, past, false],
        [true, true, future, false],
        [true, false, null, false],
        [true, false, past, false],
        [false, true, past, true],
        [false, true, future, true],
        [false, false, past, true],
    ] as const

    it.each(cases)(
        'with completed=%s, auto-complete %s and date %s it writes %s',
        async (completed, autoComplete, eventDate, writes) => {
            // Timed, so "now" means that minute rather than the whole day (TL-3).
            const status = buildApplicationTrackerStatus({
                completed,
                eventDate,
                eventHasTime: eventDate !== null,
            })
            const tracker = buildApplicationTracker({ statuses: [status] })
            api.updateApplicationTrackerStatus.mockImplementation((s) =>
                Promise.resolve({ ...status, completed: s.completed }),
            )
            const userStore = useUserStore()
            const applicationStore = useApplicationStore()
            userStore.user = buildUser({ autoCompleteStatuses: autoComplete })
            seedApplicationTrackers([tracker])

            await applicationStore.toggleApplicationTrackerStatusComplete(tracker.id, status, NOW)

            expect(api.updateApplicationTrackerStatus).toHaveBeenCalledExactlyOnceWith(
                statusUpdateOf({ ...status, completed: writes }),
            )
            expect(applicationStore.applicationTrackers[0].statuses[0].completed).toBe(writes)
        },
    )

    it('counts a past step done when the user auto-completes', async () => {
        const status = buildApplicationTrackerStatus({ completed: null, eventDate: past })
        api.updateApplicationTrackerStatus.mockResolvedValue(status)

        await useApplicationStore().toggleApplicationTrackerStatusComplete('t', status, NOW)

        expect(api.updateApplicationTrackerStatus).toHaveBeenCalledWith(
            expect.objectContaining({ completed: false }),
        )
    })

    it('reads the clock when no time is given', async () => {
        vi.useFakeTimers({ toFake: ['Date'] })
        vi.setSystemTime(NOW)
        const status = buildApplicationTrackerStatus({ completed: null, eventDate: past })
        api.updateApplicationTrackerStatus.mockResolvedValue(status)

        await useApplicationStore().toggleApplicationTrackerStatusComplete('t', status)

        expect(api.updateApplicationTrackerStatus).toHaveBeenCalledWith(
            expect.objectContaining({ completed: false }),
        )
    })

    it('returns the row the api wrote', async () => {
        const status = buildApplicationTrackerStatus()
        const written = { ...status, completed: true }
        api.updateApplicationTrackerStatus.mockResolvedValue(written)

        await expect(
            useApplicationStore().toggleApplicationTrackerStatusComplete('t', status, NOW),
        ).resolves.toEqual(written)
    })

    it('leaves the step as it was when the write fails', async () => {
        const status = buildApplicationTrackerStatus({ completed: null })
        const tracker = buildApplicationTracker({ statuses: [status] })
        api.updateApplicationTrackerStatus.mockRejectedValue(new Error('db down'))
        const applicationStore = useApplicationStore()
        seedApplicationTrackers([tracker])

        await expect(
            applicationStore.toggleApplicationTrackerStatusComplete(tracker.id, status, NOW),
        ).rejects.toThrow('db down')

        expect(applicationStore.applicationTrackers[0].statuses[0].completed).toBeNull()
    })
})

describe("an application's pros and cons, contacts and documents", () => {
    /** Trackers `u` and `t`, with `t` second so a lookup that takes the first one fails, holding `patch` and read back with `read`. */
    function trackers(
        patch: Partial<ApplicationTracker> = {},
        read: Partial<ApplicationTracker> = patch,
    ) {
        const applicationStore = useApplicationStore()
        const t = buildApplicationTracker({ id: 't', ...patch })
        const u = buildApplicationTracker({ id: 'u' })
        seedApplicationTrackers([u, t])
        api.getApplicationTracker.mockImplementation(() => Promise.resolve({ ...t, ...read }))
        return applicationStore
    }

    describe('pros and cons', () => {
        const input = {
            applicationTrackerId: 't',
            side: 'pro' as const,
            title: 'Remote',
            notes: null,
            weight: 3,
        }

        it('create re-reads its tracker and returns the id', async () => {
            const item = buildApplicationProCon({ id: 'p' })
            api.createApplicationProCon.mockResolvedValue('p')
            const applicationStore = trackers({}, { prosCons: [item] })

            expect(await applicationStore.createApplicationProCon(input)).toBe('p')

            expect(api.createApplicationProCon).toHaveBeenCalledExactlyOnceWith(input)
            expect(api.getApplicationTracker).toHaveBeenCalledExactlyOnceWith('t')
            expect(applicationStore.applicationTrackers[1].prosCons).toEqual([item])
        })

        it('update swaps the written row in place', async () => {
            const [a, b] = [buildApplicationProCon(), buildApplicationProCon()]
            const written = { ...b, title: 'Changed' }
            api.updateApplicationProCon.mockResolvedValue(written)
            const applicationStore = trackers({ prosCons: [a, b] })

            await applicationStore.updateApplicationProCon('t', written)

            expect(api.updateApplicationProCon).toHaveBeenCalledExactlyOnceWith(written)
            expect(applicationStore.applicationTrackers[1].prosCons).toEqual([a, written])
        })

        it('update adds nothing to a tracker that does not hold it', async () => {
            const held = buildApplicationProCon()
            api.updateApplicationProCon.mockResolvedValue(buildApplicationProCon())
            const applicationStore = trackers({ prosCons: [held] })

            await applicationStore.updateApplicationProCon('t', held)
            await applicationStore.updateApplicationProCon('missing', held)

            expect(applicationStore.applicationTrackers[1].prosCons).toEqual([held])
            expect(applicationStore.applicationTrackers[0].prosCons).toEqual([])
        })

        it('delete removes only that one', async () => {
            const [a, b] = [buildApplicationProCon(), buildApplicationProCon()]
            api.deleteApplicationProCon.mockResolvedValue(true)
            const applicationStore = trackers({ prosCons: [a, b] })

            expect(await applicationStore.deleteApplicationProCon('t', a.id)).toBe(true)

            expect(api.deleteApplicationProCon).toHaveBeenCalledExactlyOnceWith(a.id)
            expect(applicationStore.applicationTrackers[1].prosCons).toEqual([b])
        })

        it('delete keeps it when the api call fails', async () => {
            const item = buildApplicationProCon()
            api.deleteApplicationProCon.mockRejectedValue(new Error('db down'))
            const applicationStore = trackers({ prosCons: [item] })

            await expect(applicationStore.deleteApplicationProCon('t', item.id)).rejects.toThrow(
                'db down',
            )

            expect(applicationStore.applicationTrackers[1].prosCons).toEqual([item])
        })
    })

    describe('contacts', () => {
        it('add re-reads its tracker and returns the id', async () => {
            const link = buildApplicationContact({ id: 'l', applicationTrackerId: 't' })
            const input = { applicationTrackerId: 't', contactId: link.contactId, role: null }
            api.createApplicationContact.mockResolvedValue('l')
            const applicationStore = trackers({}, { contacts: [link] })

            expect(await applicationStore.addApplicationContact(input)).toBe('l')

            expect(api.createApplicationContact).toHaveBeenCalledExactlyOnceWith(input)
            expect(applicationStore.applicationTrackers[1].contacts).toEqual([link])
        })

        it('update swaps the written row into its own tracker and returns it', async () => {
            const [a, b] = ['a', 'b'].map((id) =>
                buildApplicationContact({ id, applicationTrackerId: 't' }),
            )
            const written = { ...b, role: 'Recruiter' }
            api.updateApplicationContact.mockResolvedValue(written)
            const applicationStore = trackers({ contacts: [a, b] })

            expect(await applicationStore.updateApplicationContact(written)).toEqual(written)

            expect(applicationStore.applicationTrackers[1].contacts).toEqual([a, written])
        })

        it('update adds nothing to a tracker that does not hold it', async () => {
            const held = buildApplicationContact({ applicationTrackerId: 't' })
            api.updateApplicationContact.mockResolvedValue(
                buildApplicationContact({ applicationTrackerId: 't' }),
            )
            const applicationStore = trackers({ contacts: [held] })

            await applicationStore.updateApplicationContact(held)

            expect(applicationStore.applicationTrackers[1].contacts).toEqual([held])
        })

        it('remove drops only that link', async () => {
            const [a, b] = [buildApplicationContact(), buildApplicationContact()]
            api.deleteApplicationContact.mockResolvedValue(true)
            const applicationStore = trackers({ contacts: [a, b] })

            expect(await applicationStore.removeApplicationContact('t', a.id)).toBe(true)

            expect(api.deleteApplicationContact).toHaveBeenCalledExactlyOnceWith(a.id)
            expect(applicationStore.applicationTrackers[1].contacts).toEqual([b])
        })
    })

    describe('documents', () => {
        it('linking a resume-folder document re-reads its tracker and returns the id', async () => {
            const doc = buildApplicationDocument({ id: 'd' })
            const input = { applicationTrackerId: 't', kind: 'resume' as const, path: 'a.md' }
            api.linkApplicationDocument.mockResolvedValue('d')
            const applicationStore = trackers({}, { documents: [doc] })

            expect(await applicationStore.linkApplicationDocument(input)).toBe('d')

            expect(api.linkApplicationDocument).toHaveBeenCalledExactlyOnceWith(input)
            expect(applicationStore.applicationTrackers[1].documents).toEqual([doc])
        })

        it('creating a document re-reads its tracker and returns the file', async () => {
            const doc = buildApplicationDocument()
            const input = {
                applicationTrackerId: 't',
                kind: 'resume' as const,
                name: 'Resume',
                sourcePath: null,
            }
            const file = { path: 'jobs/Resume.md' } as never
            api.createApplicationDocument.mockResolvedValue(file)
            const applicationStore = trackers({}, { documents: [doc] })

            expect(await applicationStore.createApplicationDocument(input)).toBe(file)

            expect(api.createApplicationDocument).toHaveBeenCalledExactlyOnceWith(input)
            expect(applicationStore.applicationTrackers[1].documents).toEqual([doc])
        })

        it('linking a file re-reads its tracker, and a cancelled dialog reads nothing', async () => {
            const applicationStore = trackers()
            api.linkApplicationFile.mockResolvedValueOnce(null)

            expect(await applicationStore.linkApplicationFile('t', 'resume')).toBeNull()
            expect(api.getApplicationTracker).not.toHaveBeenCalled()

            api.linkApplicationFile.mockResolvedValueOnce('d')
            expect(await applicationStore.linkApplicationFile('t', 'cover-letter')).toBe('d')
            expect(api.linkApplicationFile).toHaveBeenLastCalledWith('t', 'cover-letter')
            expect(api.getApplicationTracker).toHaveBeenCalledExactlyOnceWith('t')
        })

        it('unlinking removes only that document', async () => {
            const [a, b] = [buildApplicationDocument(), buildApplicationDocument()]
            api.deleteApplicationDocument.mockResolvedValue(true)
            const applicationStore = trackers({ documents: [a, b] })

            expect(await applicationStore.unlinkApplicationDocument('t', b.id)).toBe(true)

            expect(api.deleteApplicationDocument).toHaveBeenCalledExactlyOnceWith(b.id)
            expect(applicationStore.applicationTrackers[1].documents).toEqual([a])
        })
    })
})

// Each lookup below puts its target second, so one that takes the first row fails.
describe('changes that find their tracker in the list', () => {
    function twoTrackers(patch: Partial<ApplicationTracker> = {}) {
        const applicationStore = useApplicationStore()
        const u = buildApplicationTracker({ id: 'u' })
        const t = buildApplicationTracker({ id: 't', ...patch })
        seedApplicationTrackers([u, t])
        return applicationStore
    }

    it('setFavorite flips only that tracker', async () => {
        api.setApplicationTrackerFavorite.mockResolvedValue()
        const applicationStore = twoTrackers()

        await applicationStore.setApplicationTrackerFavorite('t', true)

        expect(applicationStore.applicationTrackers.map((t) => t.favorite)).toEqual([false, true])
    })

    it('setFavorite on a tracker it does not hold changes nothing', async () => {
        api.setApplicationTrackerFavorite.mockResolvedValue()
        const applicationStore = twoTrackers()

        await applicationStore.setApplicationTrackerFavorite('missing', true)

        expect(applicationStore.applicationTrackers.map((t) => t.favorite)).toEqual([false, false])
    })

    it('updateApplicationTracker sends only what it writes and swaps in the written tracker', async () => {
        const applicationStore = twoTrackers()
        const written = { ...applicationStore.applicationTrackers[1], notes: 'Called back' }
        api.updateApplicationTracker.mockResolvedValue(written)

        await applicationStore.updateApplicationTracker(written)

        // The whole tracker in, its listing and steps left behind (sc-475).
        expect(api.updateApplicationTracker).toHaveBeenCalledExactlyOnceWith({
            id: written.id,
            jobSearchId: written.jobSearchId,
            notes: 'Called back',
            origin: null,
        })
        expect(applicationStore.applicationTrackers.map((t) => t.notes)).toEqual([
            null,
            'Called back',
        ])
    })

    it('updateApplicationTracker adds nothing for a tracker it does not hold', async () => {
        const applicationStore = twoTrackers()
        const stranger = buildApplicationTracker()
        api.updateApplicationTracker.mockResolvedValue(stranger)

        await applicationStore.updateApplicationTracker(stranger)

        expect(Object.keys(applicationStore.applicationTrackers)).toEqual(['0', '1'])
        expect(applicationStore.applicationTrackers.map((t) => t.id)).toEqual(['u', 't'])
    })

    it('delete takes the listing of the tracker it deletes', async () => {
        api.deleteApplicationTracker.mockResolvedValue(true)
        const applicationStore = twoTrackers()
        const [u] = applicationStore.applicationTrackers

        await applicationStore.deleteApplicationTracker('t')

        expect(applicationStore.applicationTrackers.map((x) => x.id)).toEqual(['u'])
        expect(
            applicationStore.applicationTrackers.map((t) => t.jobListing).map((l) => l.id),
        ).toEqual([u.jobListing.id])
    })

    it('a listing update patches the tracker holding it', async () => {
        const applicationStore = twoTrackers()
        const listing = applicationStore.applicationTrackers[1].jobListing
        api.updateJobListing.mockResolvedValue({ ...listing, jobTitle: 'Renamed' })

        await applicationStore.updateJobListing(listing)

        expect(applicationStore.applicationTrackers.map((t) => t.jobListing.jobTitle)).toEqual([
            'Software Engineer',
            'Renamed',
        ])
    })

    it('a listing no tracker holds leaves every tracker alone', async () => {
        const applicationStore = twoTrackers()
        const stranger = buildJobListing({ jobTitle: 'Stranger' })
        api.updateJobListing.mockResolvedValue(stranger)

        await applicationStore.updateJobListing(stranger)

        expect(Object.keys(applicationStore.applicationTrackers)).toEqual(['0', '1'])
        expect(applicationStore.applicationTrackers.map((t) => t.jobListing.jobTitle)).toEqual([
            'Software Engineer',
            'Software Engineer',
        ])
    })

    it('a step update lands in its own tracker', async () => {
        const status = buildApplicationTrackerStatus({ status: 'Applied' })
        const applicationStore = twoTrackers({ statuses: [status] })
        const written = { ...status, status: 'Applied!' }
        api.updateApplicationTrackerStatus.mockResolvedValue(written)

        await applicationStore.updateApplicationTrackerStatus('t', written)

        expect(applicationStore.applicationTrackers[1].statuses).toEqual([written])
        expect(applicationStore.applicationTrackers[0].statuses).toEqual([])
    })

    it('a step with a new date re-reads its tracker instead of swapping the row', async () => {
        const status = buildApplicationTrackerStatus({ eventDate: past })
        const applicationStore = twoTrackers({ statuses: [status] })
        const written = { ...status, eventDate: future }
        const reread = { ...applicationStore.applicationTrackers[1], statuses: [written] }
        api.updateApplicationTrackerStatus.mockResolvedValue(written)
        api.getApplicationTracker.mockResolvedValue(reread)

        await applicationStore.updateApplicationTrackerStatus('t', written)

        expect(api.getApplicationTracker).toHaveBeenCalledExactlyOnceWith('t')
        expect(applicationStore.applicationTrackers[1]).toEqual(reread)
    })

    it('a dated step whose date is unchanged is swapped without a re-read', async () => {
        const status = buildApplicationTrackerStatus({ eventDate: past, status: 'Applied' })
        const applicationStore = twoTrackers({ statuses: [status] })
        const written = { ...status, eventDate: new Date(past), status: 'Applied!' }
        api.updateApplicationTrackerStatus.mockResolvedValue(written)

        await applicationStore.updateApplicationTrackerStatus('t', written)

        expect(api.getApplicationTracker).not.toHaveBeenCalled()
        expect(applicationStore.applicationTrackers[1].statuses).toEqual([written])
    })

    it('moving a step calls the api, then re-reads its tracker', async () => {
        const applicationStore = twoTrackers()
        const reread = { ...applicationStore.applicationTrackers[1], notes: 'reread' }
        const order: string[] = []
        api.moveApplicationTrackerStatus.mockImplementation(() => {
            order.push('move')
            return Promise.resolve(buildApplicationTrackerStatus())
        })
        api.getApplicationTracker.mockImplementation(() => {
            order.push('read')
            return Promise.resolve(reread)
        })

        await applicationStore.moveApplicationTrackerStatus('t', 's', 'b', true)

        expect(api.moveApplicationTrackerStatus).toHaveBeenCalledExactlyOnceWith('s', 'b', true)
        expect(order).toEqual(['move', 'read'])
        expect(applicationStore.applicationTrackers[1].notes).toBe('reread')
    })

    it('marking steps complete sends their ids and swaps in only the rows written', async () => {
        const [a, b, c] = [0, 1, 2].map((position) =>
            buildApplicationTrackerStatus({ position: keyAt(position) }),
        )
        const applicationStore = twoTrackers({ statuses: [a, b, c] })
        const doneB = { ...b, completed: true }
        const doneC = { ...c, completed: true }
        api.markApplicationTrackerStatusesComplete.mockResolvedValue([doneB, doneC])

        await applicationStore.markApplicationTrackerStatusesComplete('t', [b, c])

        expect(api.markApplicationTrackerStatusesComplete).toHaveBeenCalledExactlyOnceWith(
            [b.id, c.id],
            true,
        )
        expect(applicationStore.applicationTrackers[1].statuses).toEqual([a, doneB, doneC])
        expect(applicationStore.applicationTrackers[0].statuses).toEqual([])
    })

    it('marking steps complete adds no row the tracker does not hold', async () => {
        const held = buildApplicationTrackerStatus()
        const applicationStore = twoTrackers({ statuses: [held] })
        api.markApplicationTrackerStatusesComplete.mockResolvedValue([
            buildApplicationTrackerStatus({ completed: true }),
        ])

        await applicationStore.markApplicationTrackerStatusesComplete('t', [held])

        expect(Object.keys(applicationStore.applicationTrackers[1].statuses)).toEqual(['0'])
        expect(applicationStore.applicationTrackers[1].statuses).toEqual([held])
    })

    it('marking steps complete on a tracker it does not hold changes nothing', async () => {
        const applicationStore = twoTrackers()
        api.markApplicationTrackerStatusesComplete.mockResolvedValue([
            buildApplicationTrackerStatus({ completed: true }),
        ])

        await applicationStore.markApplicationTrackerStatusesComplete('missing', [])

        expect(applicationStore.applicationTrackers.map((t) => t.statuses)).toEqual([[], []])
    })

    it('removing a pro/con, contact or document of a tracker it does not hold still deletes it', async () => {
        api.deleteApplicationProCon.mockResolvedValue(true)
        api.deleteApplicationContact.mockResolvedValue(true)
        api.deleteApplicationDocument.mockResolvedValue(true)
        const applicationStore = twoTrackers()

        await expect(applicationStore.deleteApplicationProCon('missing', 'p')).resolves.toBe(true)
        await expect(applicationStore.removeApplicationContact('missing', 'c')).resolves.toBe(true)
        await expect(applicationStore.unlinkApplicationDocument('missing', 'd')).resolves.toBe(true)
    })

    it('a contact update for a tracker it does not hold returns the row', async () => {
        const written = buildApplicationContact({ applicationTrackerId: 'missing' })
        api.updateApplicationContact.mockResolvedValue(written)

        await expect(twoTrackers().updateApplicationContact(written)).resolves.toEqual(written)
    })
})

describe('reads back after a create', () => {
    it('createApplication rejects and adds nothing when the new tracker cannot be read', async () => {
        const search = buildJobSearch()
        useJobSearchStore().jobSearches = [search]
        api.createApplication.mockResolvedValue('new')
        api.getApplicationTracker.mockResolvedValue(null)
        const applicationStore = useApplicationStore()

        await expect(
            applicationStore.createApplication({
                ...buildJobListing(),
                companyId: null,
                hirerId: null,
                compensationId: null,
                description: null,
            }),
        ).rejects.toThrow('applicationTracker new not found after create')

        expect(applicationStore.applicationTrackers).toEqual([])
        expect(applicationStore.applicationTrackers.map((t) => t.jobListing)).toEqual([])
    })
})

describe('prosConsOf', () => {
    const rule = {
        id: 'r',
        objectCreated: NOW,
        objectUpdated: null,
        objectDeleted: null,
        side: 'pro' as const,
        title: null,
        weight: 3,
        condition: { type: 'ratingAtLeast' as const, rating: 40 },
    }

    it("rates by the listing's company as the company store holds it", () => {
        const company = buildCompany({ reviewsRating: 10 })
        const decoy = buildCompany({ reviewsRating: 10 })
        const tracker = buildApplicationTracker({ jobListing: buildJobListing({ company }) })
        useSettingsStore().proConRules = [rule]
        useCompanyStore().companies = [decoy, { ...company, reviewsRating: 45 }]

        const keys = useApplicationStore()
            .prosConsOf(tracker, NOW)
            .map((e) => e.key)

        expect(keys).toEqual(['rule:r'])
    })

    it('weighs for the cards and the sort what it lists for the details', () => {
        const company = buildCompany({ reviewsRating: 45 })
        const tracker = buildApplicationTracker({
            jobListing: buildJobListing({ company }),
            prosCons: [buildApplicationProCon({ side: 'con', weight: 1 })],
        })
        useSettingsStore().proConRules = [rule]
        useCompanyStore().companies = [company]
        const store = useApplicationStore()
        const sides = (entries: readonly { side: string; weight: number }[]) =>
            entries.map((e) => [e.side, e.weight]).sort()

        expect(sides(store.prosConsWeighedOf(tracker, NOW))).toEqual(
            sides(store.prosConsOf(tracker, NOW)),
        )
        expect(store.prosConsWeighedOf(tracker, NOW)).toHaveLength(2)
    })

    it('matches no rating rule when the company is not loaded', () => {
        const company = buildCompany({ reviewsRating: 45 })
        const tracker = buildApplicationTracker({ jobListing: buildJobListing({ company }) })
        useSettingsStore().proConRules = [rule]
        useCompanyStore().companies = [buildCompany({ reviewsRating: 45 })]

        expect(useApplicationStore().prosConsOf(tracker, NOW)).toEqual([])
    })
})

describe('the tables behind the trackers (sc-357)', () => {
    it('shows a company edit on every tracker naming it, as company or agency', () => {
        const company = buildCompany({ name: 'Acme' })
        const at = buildApplicationTracker({ jobListing: buildJobListing({ company }) })
        const via = buildApplicationTracker({
            jobSearchId: at.jobSearchId,
            jobListing: buildJobListing({ company: buildCompany(), hirer: company }),
        })
        const store = useApplicationStore()
        seedApplicationTrackers([at, via])

        useCompanyStore().replaceCompany({ ...company, name: 'Acme Inc' })

        expect(store.trackerById.get(at.id)?.jobListing.company?.name).toBe('Acme Inc')
        expect(store.trackerById.get(via.id)?.jobListing.hirer?.name).toBe('Acme Inc')
    })

    it('reads a deleted company as none', () => {
        const company = buildCompany()
        const tracker = buildApplicationTracker({ jobListing: buildJobListing({ company }) })
        const store = useApplicationStore()
        seedApplicationTrackers([tracker])

        useCompanyStore().companies = []

        expect(store.applicationTrackers[0]?.jobListing.company).toBeNull()
    })

    it('keeps the objects of a tracker another write left alone', async () => {
        const kept = buildApplicationTracker()
        const changed = buildApplicationTracker({ jobSearchId: kept.jobSearchId })
        const store = useApplicationStore()
        seedApplicationTrackers([kept, changed])
        const before = store.trackerById.get(kept.id)
        api.setApplicationTrackerFavorite.mockResolvedValue(undefined)

        await store.setApplicationTrackerFavorite(changed.id, true)

        expect(store.trackerById.get(changed.id)?.favorite).toBe(true)
        expect(store.trackerById.get(kept.id)).toBe(before)
    })

    it('keeps the child lists of a tracker whose own columns changed', async () => {
        const tracker = buildApplicationTracker({
            statuses: [buildApplicationTrackerStatus()],
            prosCons: [buildApplicationProCon()],
        })
        const store = useApplicationStore()
        seedApplicationTrackers([tracker])
        const before = store.trackerById.get(tracker.id)
        api.setApplicationTrackerFavorite.mockResolvedValue(undefined)

        await store.setApplicationTrackerFavorite(tracker.id, true)

        const after = store.trackerById.get(tracker.id)
        expect(after).not.toBe(before)
        expect(after?.statuses).toBe(before?.statuses)
        expect(after?.prosCons).toBe(before?.prosCons)
    })

    it('leaves out a tracker whose search is not held', () => {
        const store = useApplicationStore()
        store.setApplicationTrackers([buildApplicationTracker()])

        expect(store.applicationTrackers).toEqual([])
    })

    it('drops the rows a re-read no longer returns, with their packages', async () => {
        const pay = buildCompensation({ id: 'pay' })
        const step = buildApplicationTrackerStatus({ id: 's', compensation: pay })
        const proCon = buildApplicationProCon({ id: 'p' })
        const tracker = buildApplicationTracker({ statuses: [step], prosCons: [proCon] })
        const store = useApplicationStore()
        seedApplicationTrackers([tracker])
        api.getApplicationTracker.mockResolvedValue({ ...tracker, statuses: [], prosCons: [] })

        await store.refreshApplicationTracker(tracker.id)

        expect(store.steps).toEqual({})
        expect(store.pay).toEqual({})
        expect(store.prosCons).toEqual({})
    })

    it('swaps a listing’s package for the one its update returns', async () => {
        const listing = buildJobListing({ compensation: buildCompensation({ id: 'old' }) })
        const tracker = buildApplicationTracker({ jobListing: listing })
        const store = useApplicationStore()
        seedApplicationTrackers([tracker])
        const fresh = buildCompensation({ id: 'new' })
        api.updateJobListing.mockResolvedValue({ ...listing, compensation: fresh })

        await store.updateJobListing(listing)

        expect(Object.keys(store.pay)).toEqual(['new'])
        expect(store.applicationTrackers[0]?.jobListing.compensation?.id).toBe('new')
    })

    it('writes a step back even while its tracker is hidden', async () => {
        const step = buildApplicationTrackerStatus({ id: 's', title: 'Old' })
        const store = useApplicationStore()
        store.setApplicationTrackers([buildApplicationTracker({ id: 't', statuses: [step] })])
        api.updateApplicationTrackerStatus.mockResolvedValue({ ...step, title: 'New' })

        await store.updateApplicationTrackerStatus('t', { ...step, title: 'New' })

        expect(store.steps.s?.title).toBe('New')
    })

    it('keeps the tracker’s object when an update returns what it holds', async () => {
        const proCon = buildApplicationProCon({ id: 'p' })
        const tracker = buildApplicationTracker({ prosCons: [proCon] })
        const store = useApplicationStore()
        seedApplicationTrackers([tracker])
        const before = store.trackerById.get(tracker.id)
        api.updateApplicationProCon.mockResolvedValue({ ...proCon })

        await store.updateApplicationProCon(tracker.id, proCon)

        expect(store.trackerById.get(tracker.id)).toBe(before)
    })

    it('takes the api’s order on a full reload that matches otherwise', async () => {
        const [a, b] = [buildApplicationTracker(), buildApplicationTracker()]
        b.jobSearchId = a.jobSearchId
        const store = useApplicationStore()
        seedApplicationTrackers([a, b])
        api.getAllApplicationTrackers.mockResolvedValue([b, a])

        await store.loadApplications()

        expect(store.applicationTrackers.map((t) => t.id)).toEqual([b.id, a.id])
    })

    it('refuses a write into a tracker it hands out', () => {
        const store = useApplicationStore()
        seedApplicationTrackers([buildApplicationTracker()])

        expect(() => {
            ;(store.applicationTrackers[0] as { notes: string | null }).notes = 'x'
        }).toThrow(TypeError)
    })
})
