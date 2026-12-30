// Swapping the tour's example search into the stores and back (sc-124, ONB-27): the
// example replaces the user's rows while it shows, pushes from main wait instead of
// mixing real rows in, and hiding it reloads from the database and leaves the stored
// tab layouts as they were.
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_ID_PREFIX } from '../../../../src/composables/tour/demoData'
import { demoView, hideDemo, showDemo } from '../../../../src/composables/tour/demoMode'
import { useAppStore } from '../../../../src/store/app'
import { useApplicationStore } from '../../../../src/store/applications'
import { useCompanyStore } from '../../../../src/store/companies'
import { useJobSearchStore } from '../../../../src/store/jobSearches'
import { useJournalStore } from '../../../../src/store/journal'
import { useTabStore } from '../../../../src/store/tabs'
import { fakeApi, type FakeApi } from '../../helpers/api'
import {
    buildApplicationTracker,
    buildCompany,
    buildDeviceSettings,
    buildJobListing,
    buildJobSearch,
    buildUser,
    buildWorkExperience,
} from '../../helpers/models'
import { usePiniaPerTest } from '../../helpers/pinia'

usePiniaPerTest()

const SEARCH = buildJobSearch({ name: 'My search' })
const COMPANY = buildCompany({ name: 'Real Co' })
const TRACKER = buildApplicationTracker({
    jobSearchId: SEARCH.id,
    jobListing: buildJobListing({ company: { id: COMPANY.id, name: COMPANY.name } }),
})
const EXPERIENCE = buildWorkExperience({ title: 'My real job' })

// tabs.ts keeps its key private; the stored value is what these cases are about.
const TAB_STORAGE_KEY = 'applicationTabs'

let api: FakeApi

beforeEach(async () => {
    localStorage.clear()
    api = fakeApi()
    api.getUser.mockResolvedValue(buildUser())
    api.getDeviceSettings.mockResolvedValue(buildDeviceSettings({ activeJobSearchId: SEARCH.id }))
    api.getAllJobSearches.mockResolvedValue([SEARCH])
    api.getAllCompanies.mockResolvedValue([COMPANY])
    api.getAllCompanyLocations.mockResolvedValue([])
    api.getAllApplicationTrackers.mockResolvedValue([TRACKER])
    api.getAllApplicationStatusOptions.mockResolvedValue([])
    api.getAllProConRules.mockResolvedValue([])
    api.getAllWorkExperiences.mockResolvedValue([EXPERIENCE])
    api.getStandaloneJournalEntries.mockResolvedValue([])
    api.getAllContacts.mockResolvedValue([])
    api.getJournalEntryTypes.mockResolvedValue([])
    api.getAllSkills.mockResolvedValue([])
    api.getAllEducation.mockResolvedValue([])
    api.getAllCertifications.mockResolvedValue([])
    api.getAllAwards.mockResolvedValue([])
    api.getAllNavigatorFolders.mockResolvedValue([])
    api.getJobSearch.mockResolvedValue(SEARCH)
    const echo = (id: string) =>
        Promise.resolve(useCompanyStore().companies.find((c) => c.id === id)!)
    api.resolveCompanyLogo.mockImplementation(echo)
    api.resolveCompanyProfile.mockImplementation(echo)
    await useAppStore().initStore()
})

// The module remembers it is showing, so every test leaves it hidden.
afterEach(() => hideDemo())

const isDemo = (row: { id: string }) => row.id.startsWith(DEMO_ID_PREFIX)

describe('showing the example', () => {
    it('replaces the searches, companies, applications and journal', async () => {
        await showDemo()
        expect(useJobSearchStore().jobSearches.map((s) => s.name)).toEqual(['Example search'])
        expect(useCompanyStore().companies.length).toBeGreaterThan(0)
        expect(useCompanyStore().companies.every(isDemo)).toBe(true)
        expect(useApplicationStore().applicationTrackers.length).toBe(6)
        expect(useApplicationStore().applicationTrackers.every(isDemo)).toBe(true)
        expect(useJournalStore().workExperiences.every(isDemo)).toBe(true)
    })

    it('makes the example the active search without saving a pick', async () => {
        await showDemo()
        const jobSearches = useJobSearchStore()
        expect(jobSearches.activeJobSearch?.name).toBe('Example search')
        expect(useApplicationStore().activeApplicationTrackers).toHaveLength(6)
        expect(api.updateDeviceSettings).not.toHaveBeenCalled()
    })

    it('holds pushes instead of re-reading', async () => {
        await showDemo()
        await useAppStore().applyChanges({ jobSearch: [SEARCH.id] })
        expect(api.getJobSearch).not.toHaveBeenCalled()
        expect(useJobSearchStore().jobSearches.map((s) => s.name)).toEqual(['Example search'])
    })

    it('puts the applications page on its list until it is hidden', async () => {
        expect(demoView.value).toBeNull()
        await showDemo()
        expect(demoView.value).toBe('list')
        await hideDemo()
        expect(demoView.value).toBeNull()
    })

    it('a second show changes nothing', async () => {
        await showDemo()
        useApplicationStore().setApplicationTrackers([])
        await showDemo()
        expect(useApplicationStore().applicationTrackers).toEqual([])
    })
})

describe('hiding it', () => {
    it('reads every store back from the database', async () => {
        await showDemo()
        api.getAllApplicationTrackers.mockClear()
        await hideDemo()
        expect(api.getAllApplicationTrackers).toHaveBeenCalledOnce()
        expect(useJobSearchStore().jobSearches).toEqual([SEARCH])
        expect(useCompanyStore().companies.map((c) => c.id)).toEqual([COMPANY.id])
        expect(useApplicationStore().applicationTrackers.map((t) => t.id)).toEqual([TRACKER.id])
        expect(useJournalStore().workExperiences.map((w) => w.title)).toEqual(['My real job'])
    })

    it('applies a push held while the example showed', async () => {
        await showDemo()
        await useAppStore().applyChanges({ jobSearch: [SEARCH.id] })
        await hideDemo()
        expect(api.getJobSearch).toHaveBeenCalledWith(SEARCH.id)
    })

    it('puts the stored tab layouts back as they were', async () => {
        useTabStore().openApplicationTracker(TRACKER.id)
        const before = localStorage.getItem(TAB_STORAGE_KEY)
        expect(before).not.toBeNull()

        await showDemo()
        useTabStore().openApplicationTracker(useApplicationStore().activeApplicationTrackers[0].id)
        expect(localStorage.getItem(TAB_STORAGE_KEY)).toContain(DEMO_ID_PREFIX)
        await hideDemo()

        expect(localStorage.getItem(TAB_STORAGE_KEY)).toBe(before)
        expect(useTabStore().openApplicationTrackerIds).toEqual(new Set([TRACKER.id]))
    })

    it('leaves no example tab when none were stored before', async () => {
        localStorage.removeItem(TAB_STORAGE_KEY)
        await showDemo()
        useTabStore().openApplicationTracker(useApplicationStore().activeApplicationTrackers[0].id)
        await hideDemo()
        // The reload may store the real search's empty layout, as every startup does.
        expect(localStorage.getItem(TAB_STORAGE_KEY) ?? '').not.toContain(DEMO_ID_PREFIX)
    })

    it('swaps the example documents folder in, and back out', async () => {
        await showDemo()
        expect(api.showExampleDocuments).toHaveBeenCalledOnce()
        await hideDemo()
        expect(api.hideExampleDocuments).toHaveBeenCalledOnce()
    })

    it("puts the Documents page's stored tabs back as they were", async () => {
        localStorage.setItem('documentTabs', JSON.stringify({ recent: ['markdown:Mine'] }))
        await showDemo()
        localStorage.setItem('documentTabs', JSON.stringify({ recent: ['markdown:Example'] }))
        await hideDemo()
        expect(JSON.parse(localStorage.getItem('documentTabs')!)).toEqual({
            recent: ['markdown:Mine'],
        })
    })

    it('does nothing when the example isn’t showing', async () => {
        api.getAllApplicationTrackers.mockClear()
        await hideDemo()
        expect(api.getAllApplicationTrackers).not.toHaveBeenCalled()
    })

    it('puts the rows from before back, and lets pushes through, when the reload fails', async () => {
        await showDemo()
        await useAppStore().applyChanges({ jobSearch: [SEARCH.id] })
        api.getAllApplicationTrackers.mockRejectedValueOnce(new Error('db gone'))
        const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
        await hideDemo()
        await flushPromises()

        expect(useJobSearchStore().jobSearches).toEqual([SEARCH])
        expect(useApplicationStore().applicationTrackers.map((t) => t.id)).toEqual([TRACKER.id])
        expect(useJournalStore().workExperiences.map((w) => w.title)).toEqual(['My real job'])
        expect(useAppStore().initialized).toBe(true)
        expect(api.getJobSearch).toHaveBeenCalledWith(SEARCH.id)
        expect(errors).toHaveBeenCalled()
    })
})

describe('a re-read already running when the example shows', () => {
    it('lands before the swap, so it can’t write real rows over the example', async () => {
        let land: (search: typeof SEARCH) => void = () => {}
        api.getJobSearch.mockImplementationOnce(() => new Promise((resolve) => (land = resolve)))
        const running = useAppStore().applyChanges({ jobSearch: [SEARCH.id] })
        await vi.waitFor(() => expect(api.getJobSearch).toHaveBeenCalled())
        const showing = showDemo()
        land(SEARCH)
        await Promise.all([running, showing])
        expect(useJobSearchStore().jobSearches.map((s) => s.name)).toEqual(['Example search'])
    })

    it('a hide before the swap leaves the real rows', async () => {
        let land: (search: typeof SEARCH) => void = () => {}
        api.getJobSearch.mockImplementationOnce(() => new Promise((resolve) => (land = resolve)))
        const running = useAppStore().applyChanges({ jobSearch: [SEARCH.id] })
        await vi.waitFor(() => expect(api.getJobSearch).toHaveBeenCalled())
        const showing = showDemo()
        const hiding = hideDemo()
        land(SEARCH)
        await Promise.all([running, showing, hiding])
        expect(useJobSearchStore().jobSearches).toEqual([SEARCH])
        expect(useApplicationStore().applicationTrackers.map((t) => t.id)).toEqual([TRACKER.id])
    })
})
