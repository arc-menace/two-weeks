// What the store records for undo, and what its entries do. The stack itself is
// covered in composables/undo.test.ts.
import { afterEach, beforeEach, describe, expect, it, type Mock } from 'vitest'
import type { TabLayout } from '../../../src/composables/tabLayout'
import type {
    ApplicationTracker,
    CompanyLocation,
    Compensation,
    ProConRule,
} from '../../../src/models'
import { emptyContactDraft, newContactFromDraft } from '../../../src/drafts/contactDraft'
import {
    noUndo,
    recordUndo,
    redo,
    resetUndo,
    setUndoScope,
    undo,
    undoBatch,
} from '../../../src/composables/undo'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { useJobSearchStore } from '../../../src/store/jobSearches'
import { useAppStore } from '../../../src/store/app'
import { useApplicationStore } from '../../../src/store/applications'
import { useCompanyStore } from '../../../src/store/companies'
import { useJournalStore } from '../../../src/store/journal'
import { useSettingsStore } from '../../../src/store/settings'
import { useTabStore } from '../../../src/store/tabs'
import { useUserStore } from '../../../src/store/user'
import { fakeApi, type FakeApi, savedDevicePatch, savedUserPatch } from '../helpers/api'
import {
    buildApplicationContact,
    buildApplicationDocument,
    buildApplicationProCon,
    buildApplicationStatusOption,
    buildApplicationTracker,
    buildApplicationTrackerStatus,
    buildCertification,
    buildCompany,
    buildCompensation,
    buildContact,
    buildEducation,
    buildJobSearch,
    buildJournalEntry,
    buildSkill,
    buildUser,
    buildDeviceSettings,
    buildWorkExperience,
    buildWorkExperienceReference,
    keyAt,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { seedApplicationTrackers } from '../helpers/applications'

usePiniaPerTest()

let api: FakeApi
let release: () => void
beforeEach(() => {
    api = fakeApi()
    resetUndo()
    release = setUndoScope(() => 'page')
})
afterEach(() => release())

type ApiName = Exclude<keyof FakeApi, 'emit'>
const mock = (name: ApiName) => api[name] as unknown as Mock

const search = buildJobSearch()

/** A store on `search` holding a tracker per id, with `tabs` open. */
/** Replaces tracker `id` with `patch` applied, as a re-read would. */
function patchTracker(id: string, patch: Partial<ApplicationTracker>) {
    const store = useApplicationStore()
    const tracker = { ...store.trackerById.get(id)!, ...patch }
    store.placeApplicationTracker(id, tracker)
    return tracker
}

function storeWith(ids: string[], tabs: TabLayout) {
    const deviceStore = useDeviceSettingsStore()
    const jobSearchStore = useJobSearchStore()
    const applicationStore = useApplicationStore()
    const tabStore = useTabStore()
    deviceStore.settings = buildDeviceSettings({ activeJobSearchId: search.id })
    jobSearchStore.jobSearches = [search]
    seedApplicationTrackers(
        ids.map((id) => buildApplicationTracker({ id, jobSearchId: search.id })),
    )
    tabStore.applicationTabs = { [search.id]: tabs }
    return { deviceStore, jobSearchStore, applicationStore, tabStore }
}

describe('deleting an application', () => {
    it('undo brings it and its tab back, and redo deletes it again', async () => {
        const tabs: TabLayout = {
            panes: [[['a', 't', 'b']]],
            recent: ['t', 'a', 'b'],
            preview: null,
        }
        const { applicationStore, tabStore } = storeWith(['a', 't', 'b'], tabs)
        const tracker = applicationStore.applicationTrackers[1]
        api.deleteApplicationTracker.mockResolvedValue(true)
        api.restoreApplicationTracker.mockResolvedValue(true)
        api.getApplicationTracker.mockResolvedValue(tracker)

        await applicationStore.deleteApplicationTracker('t')
        expect(tabStore.tabLayout.panes).toEqual([[['a', 'b']]])

        expect(await undo()).toBe(true)
        expect(applicationStore.applicationTrackers.map((t) => t.id)).toContain('t')
        expect(tabStore.tabLayout).toEqual(tabs)

        expect(await redo()).toBe(true)
        expect(api.deleteApplicationTracker).toHaveBeenCalledTimes(2)
        expect(tabStore.tabLayout.panes).toEqual([[['a', 'b']]])

        // The replay recorded nothing of its own: one undo left, then none.
        seedApplicationTrackers(applicationStore.applicationTrackers.filter((t) => t.id !== 't'))
        expect(await undo()).toBe(true)
        expect(await undo()).toBe(false)
    })

    it('does not reopen a tab from an earlier delete', async () => {
        const { applicationStore, tabStore } = storeWith(['a', 't'], {
            panes: [[['a', 't']]],
            recent: ['t', 'a'],
            preview: null,
        })
        const tracker = applicationStore.applicationTrackers[1]
        api.deleteApplicationTracker.mockResolvedValue(true)
        api.restoreApplicationTracker.mockResolvedValue(true)
        api.getApplicationTracker.mockResolvedValue(tracker)

        await applicationStore.deleteApplicationTracker('t')
        await undo()
        tabStore.closeApplicationTab('t', noUndo)
        await applicationStore.deleteApplicationTracker('t')
        await undo()

        expect(tabStore.tabLayout.panes).toEqual([[['a']]])
    })

    it('undo is refused when the restored application cannot be read back', async () => {
        const { applicationStore, tabStore } = storeWith(['t'], {
            panes: [[['t']]],
            recent: ['t'],
            preview: null,
        })
        api.deleteApplicationTracker.mockResolvedValue(true)
        api.restoreApplicationTracker.mockResolvedValue(true)
        api.getApplicationTracker.mockResolvedValue(null)

        await applicationStore.deleteApplicationTracker('t')

        expect(await undo()).toBe(false)
        expect(applicationStore.applicationTrackers).toEqual([])
        expect(tabStore.tabLayout.panes).toEqual([])
    })

    it('a restore forgets the tab it reopened', async () => {
        const { applicationStore, tabStore } = storeWith(['a', 't'], {
            panes: [[['a', 't']]],
            recent: ['t', 'a'],
            preview: null,
        })
        const tracker = applicationStore.applicationTrackers[1]
        api.deleteApplicationTracker.mockResolvedValue(true)
        api.restoreApplicationTracker.mockResolvedValue(true)
        api.getApplicationTracker.mockResolvedValue(tracker)

        await applicationStore.deleteApplicationTracker('t')
        await undo()
        tabStore.closeApplicationTab('t', noUndo)
        tabStore.reopenRestoredTracker('t', search.id)

        expect(tabStore.tabLayout.panes).toEqual([[['a']]])
    })

    it('a delete that finds nothing forgets the tab an earlier one closed', async () => {
        const { applicationStore, tabStore } = storeWith(['a', 't'], {
            panes: [[['a', 't']]],
            recent: ['t', 'a'],
            preview: null,
        })
        api.deleteApplicationTracker.mockResolvedValueOnce(true).mockResolvedValueOnce(false)

        await applicationStore.deleteApplicationTracker('t')
        await applicationStore.deleteApplicationTracker('t')
        tabStore.reopenRestoredTracker('t', search.id)

        expect(tabStore.tabLayout.panes).toEqual([[['a']]])
    })

    it('records nothing when there was nothing to delete', async () => {
        const { applicationStore } = storeWith(['t'], {
            panes: [[['t']]],
            recent: ['t'],
            preview: null,
        })
        api.deleteApplicationTracker.mockResolvedValue(false)

        await applicationStore.deleteApplicationTracker('t')

        expect(await undo()).toBe(false)
    })
})

// covers UNDO-10
describe('an application with unsaved edits', () => {
    const noTabs: TabLayout = { panes: [], recent: [], preview: null }

    it('is not deleted by the undo of its create', async () => {
        const { applicationStore, tabStore } = storeWith([], noTabs)
        const tracker = buildApplicationTracker({ id: 'n', jobSearchId: search.id })
        api.createApplication.mockResolvedValue('n')
        api.getApplicationTracker.mockResolvedValue(tracker)
        await applicationStore.createApplication(inputOf(tracker.jobListing) as never)
        tabStore.dirtyApplicationTabs = new Set(['n'])

        expect(await undo()).toBe(false)

        expect(api.deleteApplicationTracker).not.toHaveBeenCalled()
        expect(applicationStore.applicationTrackers.map((t) => t.id)).toEqual(['n'])
    })

    it('keeps the company made with it too', async () => {
        const { applicationStore, tabStore } = storeWith([], noTabs)
        const company = buildCompany({ id: 'made' })
        const tracker = buildApplicationTracker({ id: 'n', jobSearchId: search.id })
        tracker.jobListing = { ...tracker.jobListing, company }
        api.createApplication.mockResolvedValue('n')
        api.getApplicationTracker.mockResolvedValue(tracker)
        api.getAllCompanies.mockResolvedValue([company])
        await undoBatch((record) =>
            applicationStore.createApplication(
                inputOf(tracker.jobListing) as never,
                null,
                { newCompany: { name: 'Made Co' } as never },
                record,
            ),
        )
        tabStore.dirtyApplicationTabs = new Set(['n'])

        expect(await undo()).toBe(false)

        expect(api.deleteApplicationTracker).not.toHaveBeenCalled()
        expect(api.deleteCompany).not.toHaveBeenCalled()
    })

    it('is not deleted again by the redo of its delete', async () => {
        const { applicationStore, tabStore } = storeWith(['t'], noTabs)
        const tracker = applicationStore.applicationTrackers[0]
        api.deleteApplicationTracker.mockResolvedValue(true)
        api.restoreApplicationTracker.mockResolvedValue(true)
        api.getApplicationTracker.mockResolvedValue(tracker)
        await applicationStore.deleteApplicationTracker('t')
        await undo()
        tabStore.dirtyApplicationTabs = new Set(['t'])

        expect(await redo()).toBe(false)

        expect(api.deleteApplicationTracker).toHaveBeenCalledOnce()
        expect(applicationStore.applicationTrackers.map((t) => t.id)).toEqual(['t'])
    })

    it('does not stop the undo of another one', async () => {
        const { applicationStore, tabStore } = storeWith(['other'], noTabs)
        const tracker = buildApplicationTracker({ id: 'n', jobSearchId: search.id })
        api.createApplication.mockResolvedValue('n')
        api.getApplicationTracker.mockResolvedValue(tracker)
        api.deleteApplicationTracker.mockResolvedValue(true)
        await applicationStore.createApplication(inputOf(tracker.jobListing) as never)
        tabStore.dirtyApplicationTabs = new Set(['other'])

        expect(await undo()).toBe(true)
    })
})

// Main sends no usage event for a call marked so (sc-752); the handlers' own suites cover that side.
describe('a replay says it is one, and the action it repeats does not', () => {
    const deletion = {
        movedTo: null,
        companyListingIds: [],
        hirerListingIds: [],
        companyLocationIds: {},
    }

    it('deleting an application', async () => {
        const { applicationStore } = storeWith(['t'], { panes: [], recent: [], preview: null })
        api.deleteApplicationTracker.mockResolvedValue(true)
        api.restoreApplicationTracker.mockResolvedValue(true)
        api.getApplicationTracker.mockResolvedValue(applicationStore.applicationTrackers[0])

        await applicationStore.deleteApplicationTracker('t')
        await undo()
        await redo()

        expect(api.deleteApplicationTracker.mock.calls).toEqual([
            ['t', undefined],
            ['t', true],
        ])
    })

    it('undoing an added application and its company', async () => {
        const { applicationStore } = storeWith([], { panes: [], recent: [], preview: null })
        const company = buildCompany({ id: 'made' })
        const tracker = buildApplicationTracker({ id: 'n', jobSearchId: search.id })
        tracker.jobListing = { ...tracker.jobListing, company }
        api.createApplication.mockResolvedValue('n')
        api.getApplicationTracker.mockResolvedValue(tracker)
        api.getAllCompanies.mockResolvedValue([company])
        api.deleteApplicationTracker.mockResolvedValue(true)
        api.deleteCompany.mockResolvedValue(deletion)
        await undoBatch((record) =>
            applicationStore.createApplication(
                inputOf(tracker.jobListing) as never,
                null,
                { newCompany: { name: 'Made Co' } as never },
                record,
            ),
        )

        await undo()

        expect(api.deleteApplicationTracker.mock.calls).toEqual([['n', true]])
        expect(api.deleteCompany.mock.calls).toEqual([['made', null, true]])
    })

    it('deleting a company', async () => {
        api.deleteCompany.mockResolvedValue(deletion)
        api.restoreCompany.mockResolvedValue(true)

        await useCompanyStore().deleteCompany('c', 'd', recordUndo)
        await undo()
        await redo()

        expect(api.deleteCompany.mock.calls).toEqual([
            ['c', 'd', undefined],
            ['c', 'd', true],
        ])
    })

    it('saving the user', async () => {
        const userStore = useUserStore()
        userStore.user = buildUser({ firstName: 'Ann' })
        api.updateUser.mockImplementation(savedUserPatch)

        await userStore.updateUser({ firstName: 'Bea' }, recordUndo)
        await undo()
        await redo()

        expect(api.updateUser.mock.calls).toEqual([
            [{ firstName: 'Bea' }, undefined],
            [{ firstName: 'Ann' }, true],
            [{ firstName: 'Bea' }, true],
        ])
    })
})

describe('deleting a timeline step', () => {
    it('restores it after the step it followed, read again on each redo', async () => {
        const step = (id: string, position: number) =>
            buildApplicationTrackerStatus({ id, position: keyAt(position) })
        const { applicationStore } = storeWith(['t'], {
            panes: [[['t']]],
            recent: ['t'],
            preview: null,
        })
        patchTracker('t', { statuses: [step('c', 2), step('a', 0), step('b', 1)] })
        api.getApplicationTracker.mockImplementation(() =>
            Promise.resolve(applicationStore.applicationTrackers[0]),
        )
        api.deleteApplicationTrackerStatus.mockResolvedValue(true)
        api.restoreApplicationTrackerStatus.mockResolvedValue(true)

        await applicationStore.deleteApplicationTrackerStatus('t', 'b')
        await undo()
        expect(api.restoreApplicationTrackerStatus).toHaveBeenLastCalledWith('b', 'a')

        patchTracker('t', { statuses: [step('b', 0), step('a', 1)] })
        await redo()
        await undo()
        expect(api.restoreApplicationTrackerStatus).toHaveBeenLastCalledWith('b', null)
    })

    it('a restore that fails reads nothing back and drops the entry', async () => {
        const applicationStore = trackerHolding({
            statuses: [buildApplicationTrackerStatus({ id: 's' })],
        })
        api.deleteApplicationTrackerStatus.mockResolvedValue(true)
        api.restoreApplicationTrackerStatus.mockResolvedValue(false)

        await applicationStore.deleteApplicationTrackerStatus('t', 's')
        api.getApplicationTracker.mockClear()

        expect(await undo()).toBe(false)
        expect(api.getApplicationTracker).not.toHaveBeenCalled()
        expect(await redo()).toBe(false)
    })
})

// covers APPS-BOARD-18
describe('taking a timeline back to a step', () => {
    const step = (id: string, position: number) =>
        buildApplicationTrackerStatus({ id, position: keyAt(position) })

    function timeline() {
        const { applicationStore } = storeWith(['t'], {
            panes: [[['t']]],
            recent: ['t'],
            preview: null,
        })
        patchTracker('t', { statuses: [step('c', 2), step('a', 0), step('d', 3), step('b', 1)] })
        api.getApplicationTracker.mockImplementation(() =>
            Promise.resolve(applicationStore.applicationTrackers[0]),
        )
        return applicationStore
    }

    it('deletes the steps in one call, and one undo restores them all in one', async () => {
        const applicationStore = timeline()
        api.deleteApplicationTrackerStatusesAfter.mockResolvedValue(['c', 'd'])
        api.restoreApplicationTrackerStatusesAfter.mockResolvedValue(true)

        expect(
            await applicationStore.deleteApplicationTrackerStatusesAfter('t', 'b', ['c', 'd']),
        ).toBe(true)
        expect(api.deleteApplicationTrackerStatusesAfter.mock.calls).toEqual([['b', ['c', 'd']]])
        expect(api.deleteApplicationTrackerStatus).not.toHaveBeenCalled()

        expect(await undo()).toBe(true)
        expect(api.restoreApplicationTrackerStatusesAfter.mock.calls).toEqual([['b', ['c', 'd']]])
        expect(await redo()).toBe(true)
        expect(api.deleteApplicationTrackerStatusesAfter).toHaveBeenLastCalledWith('b', ['c', 'd'])
        expect(await undo()).toBe(true)
        expect(await undo()).toBe(false)
    })

    it('records nothing when the timeline has changed and main refuses', async () => {
        const applicationStore = timeline()
        api.deleteApplicationTrackerStatusesAfter.mockRejectedValue(new Error('changed'))
        await expect(
            applicationStore.deleteApplicationTrackerStatusesAfter('t', 'b', ['c']),
        ).rejects.toThrow('changed')
        expect(await undo()).toBe(false)
    })

    it('can be undone even when the read after the delete fails', async () => {
        const applicationStore = timeline()
        api.deleteApplicationTrackerStatusesAfter.mockResolvedValue(['c', 'd'])
        api.restoreApplicationTrackerStatusesAfter.mockResolvedValue(true)
        api.getApplicationTracker.mockRejectedValueOnce(new Error('locked'))
        await expect(
            applicationStore.deleteApplicationTrackerStatusesAfter('t', 'b', ['c', 'd']),
        ).rejects.toThrow('locked')
        expect(await undo()).toBe(true)
        expect(api.restoreApplicationTrackerStatusesAfter).toHaveBeenCalledOnce()
    })
})

describe('closing a tab', () => {
    it('undo reopens it where it was', async () => {
        const tabs: TabLayout = { panes: [[['a'], ['b']]], recent: ['b', 'a'], preview: null }
        const { tabStore } = storeWith(['a', 'b'], tabs)

        tabStore.closeApplicationTab('b')
        await undo()

        expect(tabStore.tabLayout).toEqual(tabs)
    })

    it('undo is refused once the application is gone', async () => {
        const { tabStore, applicationStore } = storeWith(['a', 'b'], {
            panes: [[['a', 'b']]],
            recent: [],
            preview: null,
        })
        tabStore.closeApplicationTab('b')
        seedApplicationTrackers(applicationStore.applicationTrackers.filter((t) => t.id !== 'b'))

        expect(await undo()).toBe(false)
        expect(tabStore.tabLayout.panes).toEqual([[['a']]])
    })
    it('redo closes it again from where it was reopened', async () => {
        const { tabStore } = storeWith(['a', 'b'], {
            panes: [[['a'], ['b']]],
            recent: ['b', 'a'],
            preview: null,
        })
        tabStore.closeApplicationTab('b')
        await undo()
        tabStore.moveApplicationTab('b', { pane: 0, group: 0, index: 0 })

        expect(await redo()).toBe(true)
        expect(tabStore.tabLayout.panes).toEqual([[['a']]])
        expect(await undo()).toBe(true)
        expect(tabStore.tabLayout.panes).toEqual([[['b', 'a']]])
    })

    it('redo is refused once the tab was closed some other way', async () => {
        const { tabStore } = storeWith(['a', 'b'], {
            panes: [[['a', 'b']]],
            recent: ['b', 'a'],
            preview: null,
        })
        tabStore.closeApplicationTab('b')
        await undo()
        tabStore.closeApplicationTab('b', noUndo)

        expect(await redo()).toBe(false)
    })

    it('records nothing for a tab that is not open', async () => {
        const { tabStore } = storeWith(['a', 'b'], {
            panes: [[['a']]],
            recent: ['a'],
            preview: null,
        })
        localStorage.clear()

        tabStore.closeApplicationTab('b')

        expect(await undo()).toBe(false)
        expect(localStorage.getItem('applicationTabs')).toBeNull()
    })
})

describe('pinning and unpinning', () => {
    it('undoing an unpin pins it again and reopens the preview it closed', async () => {
        const tabs: TabLayout = { panes: [[['a', 'p']]], recent: ['a', 'p'], preview: 'p' }
        const { tabStore } = storeWith(['a', 'p'], tabs)

        tabStore.unpinApplicationTab('a')
        expect(tabStore.tabLayout.panes).toEqual([[['a']]])

        await undo()

        expect(tabStore.tabLayout).toEqual(tabs)
    })

    it('undoing a pin is refused while the tab has unsaved edits', async () => {
        const { tabStore } = storeWith(['a'], { panes: [[['a']]], recent: ['a'], preview: 'a' })
        tabStore.pinApplicationTab('a', true)
        tabStore.dirtyApplicationTabs = new Set(['a'])

        expect(await undo()).toBe(false)
        expect(tabStore.tabLayout.preview).toBeNull()
    })

    it('undoing a pin is refused once the tab is closed, and redo pins it again', async () => {
        const { tabStore } = storeWith(['a'], { panes: [[['a']]], recent: ['a'], preview: 'a' })
        tabStore.pinApplicationTab('a', true)
        expect(await undo()).toBe(true)
        expect(tabStore.tabLayout.preview).toBe('a')

        expect(await redo()).toBe(true)
        expect(tabStore.tabLayout.preview).toBeNull()

        tabStore.closeApplicationTab('a', noUndo)
        expect(await undo()).toBe(false)
    })

    it('redoing a pin is refused once the tab is no longer the preview', async () => {
        const { tabStore } = storeWith(['a', 'b'], {
            panes: [[['a']]],
            recent: ['a'],
            preview: 'a',
        })
        tabStore.pinApplicationTab('a', true)
        await undo()
        tabStore.openApplicationTracker('b')

        expect(await redo()).toBe(false)
    })

    it('redoing an unpin is refused while the tab has unsaved edits, or once it is closed', async () => {
        const { tabStore } = storeWith(['a'], { panes: [[['a']]], recent: ['a'], preview: null })
        tabStore.unpinApplicationTab('a')
        await undo()
        tabStore.dirtyApplicationTabs = new Set(['a'])
        expect(await redo()).toBe(false)

        tabStore.dirtyApplicationTabs = new Set()
        tabStore.unpinApplicationTab('a')
        await undo()
        tabStore.closeApplicationTab('a', noUndo)
        expect(await redo()).toBe(false)
    })

    it('undoing an unpin is refused once the tab is no longer the preview', async () => {
        const { tabStore } = storeWith(['a', 'b'], {
            panes: [[['a']]],
            recent: ['a'],
            preview: null,
        })
        tabStore.unpinApplicationTab('a')
        tabStore.openApplicationTracker('b')

        expect(await undo()).toBe(false)
    })

    it('redoing an unpin closes the preview again', async () => {
        const { tabStore } = storeWith(['a', 'p'], {
            panes: [[['a', 'p']]],
            recent: ['a', 'p'],
            preview: 'p',
        })
        tabStore.unpinApplicationTab('a')
        expect(await undo()).toBe(true)

        expect(await redo()).toBe(true)
        expect(tabStore.tabLayout).toEqual({ panes: [[['a']]], recent: ['a'], preview: 'a' })
    })

    it('undoing an unpin does not reopen a preview whose application is gone', async () => {
        const { tabStore, applicationStore } = storeWith(['a', 'p'], {
            panes: [[['a', 'p']]],
            recent: ['a', 'p'],
            preview: 'p',
        })
        tabStore.unpinApplicationTab('a')
        seedApplicationTrackers(applicationStore.applicationTrackers.filter((t) => t.id !== 'p'))

        expect(await undo()).toBe(true)
        expect(tabStore.tabLayout).toEqual({ panes: [[['a']]], recent: ['a'], preview: null })
    })

    it('records nothing for a pin of a tab that is not the preview', async () => {
        const { tabStore } = storeWith(['a'], { panes: [[['a']]], recent: ['a'], preview: null })

        tabStore.pinApplicationTab('a', true)

        expect(await undo()).toBe(false)
        expect(tabStore.tabLayout.preview).toBeNull()
    })

    it('records nothing for an unpin that changes nothing', async () => {
        const { tabStore } = storeWith(['a'], { panes: [[['a']]], recent: ['a'], preview: 'a' })

        tabStore.unpinApplicationTab('a')

        expect(await undo()).toBe(false)
    })

    it('records nothing for the automatic pin on an edit', async () => {
        const { tabStore } = storeWith(['a'], { panes: [[['a']]], recent: ['a'], preview: 'a' })

        tabStore.pinApplicationTab('a')

        expect(tabStore.tabLayout.preview).toBeNull()
        expect(await undo()).toBe(false)
    })
})

describe('deleting a contact', () => {
    it('undo refreshes only the jobs it was a reference on', async () => {
        const contact = buildContact()
        const linked = buildWorkExperience()
        linked.references = [buildWorkExperienceReference({ workExperienceId: linked.id, contact })]
        const other = buildWorkExperience()
        const journalStore = useJournalStore()
        journalStore.contacts = [contact]
        journalStore.workExperiences = [linked, other]
        api.deleteContact.mockResolvedValue(true)
        api.restoreContact.mockResolvedValue(true)
        api.getAllContacts.mockResolvedValue([contact])
        // A copy: the delete filters the store's own object.
        api.getWorkExperience.mockResolvedValue({ ...linked, references: [...linked.references] })

        await journalStore.deleteContact(contact.id)
        expect(await undo()).toBe(true)

        expect(api.getWorkExperience).toHaveBeenCalledExactlyOnceWith(linked.id)
        expect(api.getAllWorkExperiences).not.toHaveBeenCalled()
        expect(journalStore.contacts).toEqual([contact])
        expect(journalStore.workExperiences[0].references).toHaveLength(1)
    })
})

describe("a contact's application links", () => {
    // The handler writes the links with the contact, so the push re-reads those applications.
    it('deleting the contact and undoing it read no application themselves', async () => {
        const contact = buildContact()
        storeWith(['t'], {
            panes: [[['t']]],
            recent: ['t'],
            preview: null,
        })
        const link = buildApplicationContact({ applicationTrackerId: 't', contactId: contact.id })
        patchTracker('t', { contacts: [link] })
        const journalStore = useJournalStore()
        journalStore.contacts = [contact]
        api.deleteContact.mockResolvedValue(true)
        api.restoreContact.mockResolvedValue(true)
        api.getAllContacts.mockResolvedValue([contact])

        await journalStore.deleteContact(contact.id)
        expect(journalStore.contacts).toEqual([])

        expect(await undo()).toBe(true)
        expect(journalStore.contacts).toEqual([contact])
        expect(api.getApplicationTracker).not.toHaveBeenCalled()
    })

    it('removing one is undone by restoring it, and redone by removing it again', async () => {
        const { applicationStore } = storeWith(['t'], {
            panes: [[['t']]],
            recent: ['t'],
            preview: null,
        })
        const link = buildApplicationContact({ id: 'l', applicationTrackerId: 't' })
        patchTracker('t', { contacts: [link] })
        api.deleteApplicationContact.mockResolvedValue(true)
        api.restoreApplicationContact.mockResolvedValue(true)
        api.getApplicationTracker.mockResolvedValue({
            ...applicationStore.applicationTrackers[0],
            contacts: [link],
        })

        await applicationStore.removeApplicationContact('t', 'l')
        expect(applicationStore.applicationTrackers[0].contacts).toEqual([])

        expect(await undo()).toBe(true)
        expect(api.restoreApplicationContact).toHaveBeenCalledExactlyOnceWith('l')
        expect(applicationStore.applicationTrackers[0].contacts).toEqual([link])

        expect(await redo()).toBe(true)
        expect(api.deleteApplicationContact).toHaveBeenCalledTimes(2)
        expect(applicationStore.applicationTrackers[0].contacts).toEqual([])
    })

    it('adding one is undone by removing it', async () => {
        const { applicationStore } = storeWith(['t'], {
            panes: [[['t']]],
            recent: ['t'],
            preview: null,
        })
        api.createApplicationContact.mockResolvedValue('l')
        api.getApplicationTracker.mockResolvedValue(applicationStore.applicationTrackers[0])
        api.deleteApplicationContact.mockResolvedValue(true)

        await applicationStore.addApplicationContact({
            applicationTrackerId: 't',
            contactId: 'k',
            role: null,
        })
        expect(await undo()).toBe(true)
        expect(api.deleteApplicationContact).toHaveBeenCalledExactlyOnceWith('l')
    })
})

describe('creating a contact', () => {
    const input = newContactFromDraft({ ...emptyContactDraft(), firstName: 'Ann' })

    it('undo deletes it and redo brings back the references added since', async () => {
        const contact = buildContact({ id: 'k' })
        const linked = buildWorkExperience()
        const journalStore = useJournalStore()
        api.createContact.mockResolvedValue('k')
        api.getAllContacts.mockResolvedValue([contact])
        api.deleteContact.mockResolvedValue(true)
        api.restoreContact.mockResolvedValue(true)

        await journalStore.createContact(input)
        linked.references = [buildWorkExperienceReference({ workExperienceId: linked.id, contact })]
        journalStore.workExperiences = [linked]
        api.getWorkExperience.mockResolvedValue({ ...linked, references: [...linked.references] })

        expect(await undo()).toBe(true)
        expect(api.deleteContact).toHaveBeenCalledExactlyOnceWith('k')
        expect(journalStore.workExperiences[0].references).toEqual([])

        expect(await redo()).toBe(true)
        expect(api.restoreContact).toHaveBeenCalledExactlyOnceWith('k')
        expect(api.getWorkExperience).toHaveBeenCalledExactlyOnceWith(linked.id)
        expect(journalStore.workExperiences[0].references).toHaveLength(1)
    })

    it('records nothing from the reference picker', async () => {
        api.createContact.mockResolvedValue('k')
        api.getAllContacts.mockResolvedValue([])

        await useJournalStore().createContact(input, noUndo)

        expect(await undo()).toBe(false)
        expect(api.deleteContact).not.toHaveBeenCalled()
    })
})

// Which ids the push names is main's side, in main/db/changes.test.ts.
describe('deleting an office an application is at', () => {
    it('each undo gives the application its office back, and its next save keeps it', async () => {
        useAppStore().initialized = true
        const company = buildCompany()
        const office: CompanyLocation = {
            id: 'o',
            objectCreated: new Date(),
            objectUpdated: null,
            objectDeleted: null,
            companyId: company.id,
            label: 'HQ',
            address: '1 Main St',
            commuteMinutes: null,
            commuteMiles: null,
        }
        const built = buildApplicationTracker({ jobSearchId: search.id })
        const at = { company, workplaceType: 'onsite' as const, companyLocationId: office.id }
        const tracker = { ...built, jobListing: { ...built.jobListing, ...at } }
        seedApplicationTrackers([tracker])
        const companyStore = useCompanyStore()
        companyStore.locations = [office]
        const listing = () => useApplicationStore().applicationTrackers[0].jobListing

        // As main reads them: a deleted office is none.
        let live = true
        const read = () => ({ ...tracker.jobListing, companyLocationId: live ? office.id : null })
        api.deleteCompanyLocation.mockImplementation(() => {
            live = false
            return Promise.resolve(true)
        })
        api.restoreCompanyLocation.mockImplementation(() => {
            live = true
            return Promise.resolve(true)
        })
        api.getAllCompanyLocations.mockImplementation(() => Promise.resolve(live ? [office] : []))
        api.getJobListing.mockImplementation(() => Promise.resolve(read()))
        api.getApplicationTracker.mockImplementation(() =>
            Promise.resolve({ ...tracker, jobListing: read() }),
        )
        api.updateJobListing.mockImplementation(() => Promise.resolve(read()))
        const rereadThenUndo = async () => {
            await useApplicationStore().refreshApplicationTracker(tracker.id)
            expect(listing().companyLocationId).toBeNull()
            expect(await undo()).toBe(true)
            await useAppStore().applyChanges({
                companyLocation: [office.id],
                jobListing: [tracker.jobListing.id],
            })
            expect(listing().companyLocationId).toBe(office.id)
        }

        await companyStore.deleteLocation(office.id)
        await rereadThenUndo()
        expect(await redo()).toBe(true)
        await rereadThenUndo()

        await useApplicationStore().updateJobListing({ ...listing(), jobTitle: 'Renamed' })
        expect(api.updateJobListing.mock.calls[0][0].companyLocationId).toBe(office.id)
    })
})

describe('creating a company', () => {
    const input = {
        name: 'Acme',
        url: null,
        description: null,
        phone: null,
        reviewsUrl: null,
        reviewsRating: null,
    }

    it('undo deletes it and redo restores it', async () => {
        api.createCompany.mockResolvedValue('c')
        api.getAllCompanies.mockResolvedValue([])
        api.deleteCompany.mockResolvedValue({
            movedTo: null,
            companyListingIds: [],
            hirerListingIds: [],
            companyLocationIds: {},
        })
        api.restoreCompany.mockResolvedValue(true)
        const companyStore = useCompanyStore()

        await companyStore.createCompany(input)
        await undo()
        await redo()

        expect(api.deleteCompany).toHaveBeenCalledExactlyOnceWith('c', null, true)
        expect(api.restoreCompany).toHaveBeenCalledExactlyOnceWith('c', null)
    })

    it('undoing a delete that moved applications moves them back', async () => {
        const deletion = {
            movedTo: 'd',
            companyListingIds: ['l'],
            hirerListingIds: [],
            companyLocationIds: { l: 'o' },
        }
        api.deleteCompany.mockResolvedValue(deletion)
        api.restoreCompany.mockResolvedValue(true)
        api.getAllCompanies.mockResolvedValue([])

        await useCompanyStore().deleteCompany('c', 'd', recordUndo)
        await undo()

        expect(api.deleteCompany).toHaveBeenCalledExactlyOnceWith('c', 'd', undefined)
        expect(api.restoreCompany).toHaveBeenCalledExactlyOnceWith('c', deletion)
    })

    it('records nothing from inside a form', async () => {
        api.createCompany.mockResolvedValue('c')
        api.getAllCompanies.mockResolvedValue([])

        await useCompanyStore().createCompany(input, noUndo)

        expect(await undo()).toBe(false)
        expect(api.deleteCompany).not.toHaveBeenCalled()
    })
})

describe('deleting education', () => {
    it('undo restores it and redo deletes it again', async () => {
        const row = buildEducation()
        api.deleteEducation.mockResolvedValue(true)
        api.restoreEducation.mockResolvedValue(true)
        api.getAllEducation.mockResolvedValue([row])
        const journalStore = useJournalStore()
        journalStore.education = [row]

        await journalStore.deleteEducation(row.id)
        expect(journalStore.education).toEqual([])
        await undo()
        expect(api.restoreEducation).toHaveBeenCalledExactlyOnceWith(row.id)
        expect(journalStore.education).toEqual([row])
        await redo()
        expect(api.deleteEducation).toHaveBeenCalledTimes(2)
    })
})

describe('skills', () => {
    it('undoing an added skill deletes it and redo restores the same row', async () => {
        const skill = buildSkill({ name: 'Rust' })
        api.createSkill.mockResolvedValue(skill.id)
        api.getAllSkills.mockResolvedValue([skill])
        api.deleteSkill.mockResolvedValue(true)
        api.restoreSkill.mockResolvedValue(true)
        const journalStore = useJournalStore()

        await journalStore.createSkill({ name: 'Rust', yearsOfExperience: null, note: null })
        await undo()
        expect(api.deleteSkill).toHaveBeenCalledExactlyOnceWith(skill.id)
        await redo()
        expect(api.restoreSkill).toHaveBeenCalledExactlyOnceWith(skill.id)
        expect(api.createSkill).toHaveBeenCalledTimes(1)
    })
})

/** A row's create input: the row without its id and timestamps. */
function inputOf<T extends { id: string; objectCreated: Date }>(row: T) {
    const {
        id: _,
        objectCreated: __,
        objectUpdated: ___,
        objectDeleted: ____,
        ...input
    } = row as T & { objectUpdated: unknown; objectDeleted: unknown }
    return input
}

/** What one delete round trip needs: the row is set up in the store and in the
 *  reads its restore makes, which return copies since the delete filters the
 *  store's own objects. */
interface DeleteCase {
    del: ApiName
    restore: ApiName
    /** What the restore reads back. */
    read: ApiName
    /** What the restore api is called with. */
    restoredWith: unknown[]
    remove: () => Promise<boolean>
    held: () => boolean
}

/** Trackers `u` and `t`, with `t` holding `patch` and read back with it. `t` is
 *  second, so a lookup that takes the first tracker fails. */
function trackerHolding(patch: Partial<ReturnType<typeof buildApplicationTracker>>) {
    const stores = storeWith(['u', 't'], { panes: [[['t']]], recent: ['t'], preview: null })
    const tracker = patchTracker('t', patch)
    api.getApplicationTracker.mockImplementation(() => Promise.resolve({ ...tracker }))
    return stores.applicationStore
}

/** Tracker `t` as the store holds it now. */
const trackerT = () => useApplicationStore().applicationTrackers.find((t) => t.id === 't')!

const deletes: [string, () => DeleteCase][] = [
    [
        'a work experience',
        () => {
            const experience = buildWorkExperience()
            const journalStore = useJournalStore()
            journalStore.workExperiences = [experience]
            api.getWorkExperience.mockImplementation(() => Promise.resolve({ ...experience }))
            api.getJournalEntryTypes.mockResolvedValue([])
            return {
                del: 'deleteWorkExperience',
                restore: 'restoreWorkExperience',
                read: 'getWorkExperience',
                restoredWith: [experience.id],
                remove: () => journalStore.deleteWorkExperience(experience.id),
                held: () => journalStore.workExperiences.some((e) => e.id === experience.id),
            }
        },
    ],
    [
        'a journal entry',
        () => {
            const experience = buildWorkExperience()
            const entry = buildJournalEntry({ workExperienceId: experience.id })
            experience.entries = [entry]
            const journalStore = useJournalStore()
            journalStore.workExperiences = [experience]
            api.getWorkExperience.mockImplementation(() =>
                Promise.resolve({
                    ...experience,
                    entries: [entry],
                }),
            )
            api.getJournalEntryTypes.mockResolvedValue([])
            return {
                del: 'deleteJournalEntry',
                restore: 'restoreJournalEntry',
                read: 'getWorkExperience',
                restoredWith: [entry.id],
                remove: () => journalStore.deleteJournalEntry(entry),
                held: () => journalStore.workExperiences[0].entries.some((e) => e.id === entry.id),
            }
        },
    ],
    [
        'a work experience reference',
        () => {
            const experience = buildWorkExperience()
            const ref = buildWorkExperienceReference({ workExperienceId: experience.id })
            experience.references = [ref]
            const journalStore = useJournalStore()
            journalStore.workExperiences = [experience]
            api.getWorkExperience.mockImplementation(() =>
                Promise.resolve({
                    ...experience,
                    references: [ref],
                }),
            )
            return {
                del: 'deleteWorkExperienceReference',
                restore: 'restoreWorkExperienceReference',
                read: 'getWorkExperience',
                restoredWith: [ref.id],
                remove: () => journalStore.removeWorkExperienceReference(experience.id, ref.id),
                held: () => journalStore.workExperiences[0].references.some((r) => r.id === ref.id),
            }
        },
    ],
    [
        'education',
        () => {
            const row = buildEducation()
            const journalStore = useJournalStore()
            journalStore.education = [row]
            api.getAllEducation.mockResolvedValue([row])
            return {
                del: 'deleteEducation',
                restore: 'restoreEducation',
                read: 'getAllEducation',
                restoredWith: [row.id],
                remove: () => journalStore.deleteEducation(row.id),
                held: () => journalStore.education.some((e) => e.id === row.id),
            }
        },
    ],
    [
        'a certification',
        () => {
            const row = buildCertification()
            const journalStore = useJournalStore()
            journalStore.certifications = [row]
            api.getAllCertifications.mockResolvedValue([row])
            return {
                del: 'deleteCertification',
                restore: 'restoreCertification',
                read: 'getAllCertifications',
                restoredWith: [row.id],
                remove: () => journalStore.deleteCertification(row.id),
                held: () => journalStore.certifications.some((c) => c.id === row.id),
            }
        },
    ],
    [
        'a skill',
        () => {
            const row = buildSkill()
            const journalStore = useJournalStore()
            journalStore.skills = [row]
            api.getAllSkills.mockResolvedValue([row])
            return {
                del: 'deleteSkill',
                restore: 'restoreSkill',
                read: 'getAllSkills',
                restoredWith: [row.id],
                remove: () => journalStore.deleteSkill(row.id),
                held: () => journalStore.skills.some((s) => s.id === row.id),
            }
        },
    ],
    [
        "an application's pro or con",
        () => {
            const proCon = buildApplicationProCon({ id: 'p' })
            const applicationStore = trackerHolding({ prosCons: [proCon] })
            return {
                del: 'deleteApplicationProCon',
                restore: 'restoreApplicationProCon',
                read: 'getApplicationTracker',
                restoredWith: ['p'],
                remove: () => applicationStore.deleteApplicationProCon('t', 'p'),
                held: () => trackerT().prosCons.some((p) => p.id === 'p'),
            }
        },
    ],
    [
        "an application's document",
        () => {
            const doc = buildApplicationDocument({ id: 'd' })
            const applicationStore = trackerHolding({ documents: [doc] })
            return {
                del: 'deleteApplicationDocument',
                restore: 'restoreApplicationDocument',
                read: 'getApplicationTracker',
                restoredWith: ['d'],
                remove: () => applicationStore.unlinkApplicationDocument('t', 'd'),
                held: () => trackerT().documents.some((d) => d.id === 'd'),
            }
        },
    ],
    [
        "an application's contact",
        () => {
            const link = buildApplicationContact({ id: 'l', applicationTrackerId: 't' })
            const applicationStore = trackerHolding({ contacts: [link] })
            return {
                del: 'deleteApplicationContact',
                restore: 'restoreApplicationContact',
                read: 'getApplicationTracker',
                restoredWith: ['l'],
                remove: () => applicationStore.removeApplicationContact('t', 'l'),
                held: () => trackerT().contacts.some((c) => c.id === 'l'),
            }
        },
    ],
    [
        'an application',
        () => {
            const { applicationStore } = storeWith(['u', 't'], {
                panes: [[['u', 't']]],
                recent: ['t', 'u'],
                preview: null,
            })
            const tracker = trackerT()
            api.getApplicationTracker.mockImplementation(() => Promise.resolve({ ...tracker }))
            return {
                del: 'deleteApplicationTracker',
                restore: 'restoreApplicationTracker',
                read: 'getApplicationTracker',
                restoredWith: ['t'],
                remove: () => applicationStore.deleteApplicationTracker('t'),
                held: () =>
                    applicationStore.applicationTrackers.some((t) => t.id === 't') &&
                    applicationStore.applicationTrackers
                        .map((t) => t.jobListing)
                        .some((l) => l.id === tracker.jobListing.id),
            }
        },
    ],
    [
        'a contact',
        () => {
            const [kept, contact] = [buildContact(), buildContact()]
            const journalStore = useJournalStore()
            journalStore.contacts = [kept, contact]
            api.getAllContacts.mockResolvedValue([kept, contact])
            return {
                del: 'deleteContact',
                restore: 'restoreContact',
                read: 'getAllContacts',
                restoredWith: [contact.id],
                remove: () => journalStore.deleteContact(contact.id),
                held: () => journalStore.contacts.some((c) => c.id === contact.id),
            }
        },
    ],
    [
        'a status option',
        () => {
            const option = buildApplicationStatusOption()
            const settingsStore = useSettingsStore()
            settingsStore.applicationStatusOptions = [option]
            // The delete reloads the list too, so the read follows the last write.
            const calls = (name: ApiName) => mock(name).mock.calls.length
            api.getAllApplicationStatusOptions.mockImplementation(() =>
                Promise.resolve(
                    calls('restoreApplicationStatusOption') >=
                        calls('deleteApplicationStatusOption')
                        ? [{ ...option }]
                        : [],
                ),
            )
            return {
                del: 'deleteApplicationStatusOption',
                restore: 'restoreApplicationStatusOption',
                read: 'getAllApplicationStatusOptions',
                restoredWith: [option.id],
                remove: () => settingsStore.deleteApplicationStatusOption(option.id),
                held: () => settingsStore.applicationStatusOptions.some((o) => o.id === option.id),
            }
        },
    ],
    [
        'a pro/con rule',
        () => {
            const rule: ProConRule = {
                id: 'rule',
                objectCreated: new Date(),
                objectUpdated: new Date(),
                objectDeleted: null,
                side: 'pro',
                title: 'Remote',
                weight: 1,
                condition: null,
            }
            const settingsStore = useSettingsStore()
            settingsStore.proConRules = [rule]
            api.getAllProConRules.mockImplementation(() => Promise.resolve([{ ...rule }]))
            return {
                del: 'deleteProConRule',
                restore: 'restoreProConRule',
                read: 'getAllProConRules',
                restoredWith: [rule.id],
                remove: () => settingsStore.deleteProConRule(rule.id),
                held: () => settingsStore.proConRules.some((r) => r.id === rule.id),
            }
        },
    ],
]

describe('deleting a journal entry with no job', () => {
    it('undo restores it without reading an experience', async () => {
        const entry = buildJournalEntry({ workExperienceId: null })
        api.deleteJournalEntry.mockResolvedValue(true)
        api.restoreJournalEntry.mockResolvedValue(true)
        api.getJournalEntryTypes.mockResolvedValue(['project'])
        api.getStandaloneJournalEntries.mockResolvedValue([entry])
        const journalStore = useJournalStore()

        await journalStore.deleteJournalEntry(entry)

        expect(await undo()).toBe(true)
        expect(api.restoreJournalEntry).toHaveBeenCalledExactlyOnceWith(entry.id)
        expect(api.getWorkExperience).not.toHaveBeenCalled()
        expect(journalStore.standaloneEntries).toEqual([entry])
        expect(journalStore.journalEntryTypes).toEqual(['project'])
    })
})

describe.each(deletes)('deleting %s', (_, make) => {
    it('undo restores it and redo deletes it again', async () => {
        const c = make()
        mock(c.del).mockResolvedValue(true)
        mock(c.restore).mockResolvedValue(true)

        expect(await c.remove()).toBe(true)
        expect(c.held()).toBe(false)

        expect(await undo()).toBe(true)
        expect(mock(c.restore)).toHaveBeenCalledExactlyOnceWith(...c.restoredWith)
        expect(c.held()).toBe(true)

        expect(await redo()).toBe(true)
        expect(mock(c.del)).toHaveBeenCalledTimes(2)
        expect(c.held()).toBe(false)

        // The replays recorded nothing of their own.
        expect(await undo()).toBe(true)
        expect(await undo()).toBe(false)
    })

    it('a restore that fails reads nothing back and drops the entry', async () => {
        const c = make()
        mock(c.del).mockResolvedValue(true)
        mock(c.restore).mockResolvedValue(false)
        await c.remove()
        mock(c.read).mockClear()

        expect(await undo()).toBe(false)
        expect(mock(c.read)).not.toHaveBeenCalled()
        expect(c.held()).toBe(false)
        expect(await redo()).toBe(false)
    })

    it('records nothing when there was nothing to delete', async () => {
        const c = make()
        mock(c.del).mockResolvedValue(false)

        expect(await c.remove()).toBe(false)

        expect(await undo()).toBe(false)
        expect(mock(c.restore)).not.toHaveBeenCalled()
    })
})

/** What one create round trip needs. */
interface CreateCase {
    del: ApiName
    restore: ApiName
    /** The id the create returns, which the undo deletes. */
    id: string
    restoredWith: unknown[]
    create: () => Promise<unknown>
}

const creates: [string, () => CreateCase][] = [
    [
        'a work experience',
        () => {
            const experience = buildWorkExperience({ id: 'w' })
            api.createWorkExperience.mockResolvedValue('w')
            api.getWorkExperience.mockImplementation(() => Promise.resolve({ ...experience }))
            api.getJournalEntryTypes.mockResolvedValue([])
            return {
                del: 'deleteWorkExperience',
                restore: 'restoreWorkExperience',
                id: 'w',
                restoredWith: ['w'],
                create: () =>
                    useJournalStore().createWorkExperience({
                        companyId: null,
                        title: 'Engineer',
                        description: null,
                        startMonth: null,
                        endMonth: null,
                        tags: [],
                    }),
            }
        },
    ],
    [
        'a work experience with its entries',
        () => {
            const entry = buildJournalEntry({ id: 'j', workExperienceId: 'w' })
            const experience = buildWorkExperience({ id: 'w', entries: [entry] })
            api.createWorkExperienceWithEntries.mockResolvedValue(experience)
            api.getWorkExperience.mockImplementation(() => Promise.resolve({ ...experience }))
            api.getJournalEntryTypes.mockResolvedValue([])
            return {
                // The job's delete takes its entries, so one call undoes the whole save.
                del: 'deleteWorkExperience',
                restore: 'restoreWorkExperience',
                id: 'w',
                restoredWith: ['w'],
                create: () =>
                    useJournalStore().createWorkExperienceWithEntries({
                        companyId: null,
                        title: 'Engineer',
                        description: null,
                        startMonth: null,
                        endMonth: null,
                        tags: [],
                        entries: [inputOf(entry)],
                    }),
            }
        },
    ],
    [
        'a journal entry',
        () => {
            const entry = buildJournalEntry({ id: 'j' })
            api.createJournalEntry.mockResolvedValue('j')
            api.getJournalEntryTypes.mockResolvedValue([])
            api.getStandaloneJournalEntries.mockResolvedValue([entry])
            return {
                del: 'deleteJournalEntry',
                restore: 'restoreJournalEntry',
                id: 'j',
                restoredWith: ['j'],
                create: () => useJournalStore().createJournalEntry(inputOf(entry)),
            }
        },
    ],
    [
        'a work experience reference',
        () => {
            const experience = buildWorkExperience()
            useJournalStore().workExperiences = [experience]
            api.createWorkExperienceReference.mockResolvedValue('r')
            api.getWorkExperience.mockImplementation(() => Promise.resolve({ ...experience }))
            return {
                del: 'deleteWorkExperienceReference',
                restore: 'restoreWorkExperienceReference',
                id: 'r',
                restoredWith: ['r'],
                create: () =>
                    useJournalStore().addWorkExperienceReference({
                        workExperienceId: experience.id,
                        contactId: 'k',
                        relationship: null,
                    }),
            }
        },
    ],
    [
        'education',
        () => {
            api.createEducation.mockResolvedValue('e')
            api.getAllEducation.mockResolvedValue([])
            return {
                del: 'deleteEducation',
                restore: 'restoreEducation',
                id: 'e',
                restoredWith: ['e'],
                create: () => useJournalStore().createEducation(inputOf(buildEducation())),
            }
        },
    ],
    [
        'a certification',
        () => {
            api.createCertification.mockResolvedValue('c')
            api.getAllCertifications.mockResolvedValue([])
            return {
                del: 'deleteCertification',
                restore: 'restoreCertification',
                id: 'c',
                restoredWith: ['c'],
                create: () => useJournalStore().createCertification(inputOf(buildCertification())),
            }
        },
    ],
    [
        'an application',
        () => {
            const { applicationStore } = storeWith([], { panes: [], recent: [], preview: null })
            const tracker = buildApplicationTracker({ id: 'n', jobSearchId: search.id })
            api.createApplication.mockResolvedValue('n')
            api.getApplicationTracker.mockImplementation(() => Promise.resolve({ ...tracker }))
            return {
                del: 'deleteApplicationTracker',
                restore: 'restoreApplicationTracker',
                id: 'n',
                restoredWith: ['n'],
                create: () =>
                    applicationStore.createApplication(inputOf(tracker.jobListing) as never),
            }
        },
    ],
    [
        "an application's pro or con",
        () => {
            const applicationStore = trackerHolding({})
            api.createApplicationProCon.mockResolvedValue('p')
            return {
                del: 'deleteApplicationProCon',
                restore: 'restoreApplicationProCon',
                id: 'p',
                restoredWith: ['p'],
                create: () =>
                    applicationStore.createApplicationProCon({
                        applicationTrackerId: 't',
                        side: 'con',
                        title: 'Long commute',
                        notes: null,
                        weight: 2,
                    }),
            }
        },
    ],
    [
        'a timeline step',
        () => {
            const steps = [
                buildApplicationTrackerStatus({ id: 'a', position: 'a0' }),
                buildApplicationTrackerStatus({ id: 's', position: 'a1' }),
            ]
            const applicationStore = trackerHolding({ statuses: steps })
            api.createApplicationTrackerStatus.mockResolvedValue('s')
            return {
                del: 'deleteApplicationTrackerStatus',
                restore: 'restoreApplicationTrackerStatus',
                id: 's',
                // Back after the step it followed when the undo took it out.
                restoredWith: ['s', 'a'],
                create: () =>
                    applicationStore.createApplicationTrackerStatus({
                        applicationTrackerId: 't',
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
                    }),
            }
        },
    ],
    [
        "an application's contact",
        () => {
            const applicationStore = trackerHolding({})
            api.createApplicationContact.mockResolvedValue('l')
            return {
                del: 'deleteApplicationContact',
                restore: 'restoreApplicationContact',
                id: 'l',
                restoredWith: ['l'],
                create: () =>
                    applicationStore.addApplicationContact({
                        applicationTrackerId: 't',
                        contactId: 'k',
                        role: null,
                    }),
            }
        },
    ],
]

describe.each(creates)('creating %s', (_, make) => {
    it('undo deletes it and redo restores it', async () => {
        const c = make()
        mock(c.del).mockResolvedValue(true)
        mock(c.restore).mockResolvedValue(true)

        await c.create()

        expect(await undo()).toBe(true)
        expect(mock(c.del)).toHaveBeenCalledOnce()
        expect(mock(c.del).mock.calls[0][0]).toBe(c.id)
        expect(await redo()).toBe(true)
        expect(mock(c.restore)).toHaveBeenCalledExactlyOnceWith(...c.restoredWith)

        expect(await undo()).toBe(true)
        expect(mock(c.del)).toHaveBeenCalledTimes(2)
        expect(await undo()).toBe(false)
    })
})

describe('undoing a change on an application in another search', () => {
    it('switches to its search first, on undo and on redo', async () => {
        const other = buildJobSearch()
        const { deviceStore, jobSearchStore, applicationStore } = storeWith(['a'], {
            panes: [[['a']]],
            recent: ['a'],
            preview: null,
        })
        const proCon = buildApplicationProCon({ id: 'p' })
        const tracker = buildApplicationTracker({
            id: 't',
            jobSearchId: other.id,
            prosCons: [proCon],
        })
        jobSearchStore.jobSearches = [search, other]
        applicationStore.placeApplicationTracker(tracker.id, tracker)
        api.updateDeviceSettings.mockImplementation(savedDevicePatch)
        api.deleteApplicationProCon.mockResolvedValue(true)
        api.restoreApplicationProCon.mockResolvedValue(true)
        api.getApplicationTracker.mockImplementation(() => Promise.resolve({ ...tracker }))
        const tabStore = useTabStore()

        await applicationStore.deleteApplicationProCon('t', 'p')
        expect(jobSearchStore.activeJobSearchId).toBe(search.id)

        await undo()
        expect(jobSearchStore.activeJobSearchId).toBe(other.id)
        expect(tabStore.focusedApplicationTrackerId).toBe('t')

        deviceStore.settings = { ...deviceStore.settings!, activeJobSearchId: search.id }
        await redo()
        expect(jobSearchStore.activeJobSearchId).toBe(other.id)
    })
})

describe('deleting a timeline step from one of several trackers', () => {
    const step = (id: string, position: number) =>
        buildApplicationTrackerStatus({ id, position: keyAt(position) })

    it('restores it after the step it followed in its own tracker', async () => {
        const { applicationStore } = storeWith(['u', 't'], {
            panes: [[['t']]],
            recent: ['t'],
            preview: null,
        })
        patchTracker('u', { statuses: [step('x', 0)] })
        patchTracker('t', { statuses: [step('a', 0), step('b', 1)] })
        api.getApplicationTracker.mockImplementation(() =>
            Promise.resolve(applicationStore.applicationTrackers[1]),
        )
        api.deleteApplicationTrackerStatus.mockResolvedValue(true)
        api.restoreApplicationTrackerStatus.mockResolvedValue(true)

        await applicationStore.deleteApplicationTrackerStatus('t', 'b')
        await undo()
        expect(api.restoreApplicationTrackerStatus).toHaveBeenLastCalledWith('b', 'a')

        await redo()
        await undo()
        expect(api.restoreApplicationTrackerStatus).toHaveBeenLastCalledWith('b', 'a')
    })

    it('restores with no position when the store does not hold its tracker', async () => {
        storeWith(['u'], { panes: [[['u']]], recent: ['u'], preview: null })
        const applicationStore = useApplicationStore()
        api.deleteApplicationTrackerStatus.mockResolvedValue(true)
        api.restoreApplicationTrackerStatus.mockResolvedValue(true)

        await applicationStore.deleteApplicationTrackerStatus('missing', 'b')
        await undo()

        expect(api.restoreApplicationTrackerStatus).toHaveBeenLastCalledWith('b', undefined)
    })
})

describe('deleting a contact referenced on several jobs', () => {
    it('undo refreshes only the jobs that referenced it, not those with other references', async () => {
        const contact = buildContact()
        const other = buildWorkExperience()
        other.references = [buildWorkExperienceReference({ workExperienceId: other.id })]
        const linked = buildWorkExperience()
        linked.references = [buildWorkExperienceReference({ workExperienceId: linked.id, contact })]
        const journalStore = useJournalStore()
        journalStore.contacts = [contact]
        journalStore.workExperiences = [other, linked]
        api.deleteContact.mockResolvedValue(true)
        api.restoreContact.mockResolvedValue(true)
        api.getAllContacts.mockResolvedValue([contact])
        api.getWorkExperience.mockResolvedValue({ ...linked, references: [...linked.references] })

        await journalStore.deleteContact(contact.id)
        expect(await undo()).toBe(true)

        expect(api.getWorkExperience).toHaveBeenCalledExactlyOnceWith(linked.id)
    })
})

/** Tracker `t` whose listing states `pay`. `held` stands in for the database's link. */
function listingWithPay(pay: Compensation) {
    const applicationStore = trackerHolding({})
    const listing = { ...trackerT().jobListing, compensation: pay }
    patchTracker('t', { jobListing: listing })
    const db = { held: pay as Compensation | null }
    api.saveJobListingWithPay.mockImplementation((_u, write) => {
        const removed = write === null ? (db.held?.id ?? null) : null
        db.held = write ? { ...pay } : null
        return Promise.resolve({
            owner: { ...listing, compensation: db.held },
            removedCompensationId: removed,
        })
    })
    api.updateJobListing.mockImplementation(() =>
        Promise.resolve({ ...listing, compensation: db.held }),
    )
    api.getJobListing.mockImplementation(() =>
        Promise.resolve({ ...listing, compensation: db.held }),
    )
    api.restoreCompensationInto.mockImplementation(() => {
        db.held = { ...pay }
        return Promise.resolve(true)
    })
    return { applicationStore, listing, db }
}

const listingPayId = () => trackerT().jobListing.compensation?.id ?? null

describe("removing a listing's pay", () => {
    it('undo restores the package into the listing in one write, and redo removes it again', async () => {
        const pay = buildCompensation({ id: 'pay' })
        const { applicationStore, listing } = listingWithPay(pay)

        await applicationStore.updateJobListing(listing, null)
        expect(listingPayId()).toBe(null)

        expect(await undo()).toBe(true)
        expect(api.restoreCompensationInto).toHaveBeenCalledExactlyOnceWith(
            { listingId: listing.id },
            'pay',
        )
        expect(api.updateJobListing).not.toHaveBeenCalled()
        expect(listingPayId()).toBe('pay')

        expect(await redo()).toBe(true)
        expect(api.saveJobListingWithPay).toHaveBeenCalledTimes(2)
        expect(api.saveJobListingWithPay).toHaveBeenLastCalledWith(
            expect.objectContaining({ id: listing.id }),
            null,
        )
        expect(listingPayId()).toBe(null)

        // The replays recorded nothing of their own.
        expect(await undo()).toBe(true)
        expect(await undo()).toBe(false)
    })

    it('undo is refused when the restore is, deleting nothing itself', async () => {
        const pay = buildCompensation({ id: 'pay' })
        const { applicationStore, listing } = listingWithPay(pay)
        await applicationStore.updateJobListing(listing, null)
        api.restoreCompensationInto.mockRejectedValue(new Error('That listing has other pay now'))

        expect(await undo()).toBe(false)
        expect(api.deleteCompensation).not.toHaveBeenCalled()
        expect(listingPayId()).toBe(null)
    })

    it('records nothing for an edit that keeps the pay', async () => {
        const pay = buildCompensation({ id: 'pay' })
        const { applicationStore, listing } = listingWithPay(pay)

        await applicationStore.updateJobListing({ ...listing, jobTitle: 'Renamed' })

        expect(await undo()).toBe(false)
    })
})

const stepNow = () => trackerT().statuses.find((s) => s.id === 's')!

/** Tracker `t` with step `s`, a counter, holding `pay`. `db` stands in for the database. */
function stepWithPay(pay: Compensation) {
    const step = buildApplicationTrackerStatus({
        id: 's',
        compensation: pay,
        compensationFromCompany: false,
    })
    const applicationStore = trackerHolding({ statuses: [step] })
    const db = { step: { ...step } }
    api.saveApplicationTrackerStatusWithPay.mockImplementation((u, write) => {
        const removed = write === null ? (db.step.compensation?.id ?? null) : null
        db.step = {
            ...db.step,
            compensation: write ? { ...pay } : null,
            compensationFromCompany: u.compensationFromCompany,
        }
        return Promise.resolve({ owner: { ...db.step }, removedCompensationId: removed })
    })
    api.getApplicationTrackerStatus.mockImplementation(() => Promise.resolve({ ...db.step }))
    api.restoreCompensationInto.mockImplementation((slot) => {
        const fromCompany = 'stepId' in slot ? slot.fromCompany : undefined
        db.step = {
            ...db.step,
            compensation: { ...pay },
            compensationFromCompany: fromCompany ?? db.step.compensationFromCompany,
        }
        return Promise.resolve(true)
    })
    return { applicationStore, step, db }
}

describe("removing a step's pay", () => {
    it("undo restores it with the step's offer-or-counter flag, and redo removes it again", async () => {
        const { applicationStore, step } = stepWithPay(buildCompensation({ id: 'pay' }))

        await applicationStore.setApplicationTrackerStatusPay('t', step, null, true)
        expect(stepNow().compensation).toBe(null)
        expect(stepNow().compensationFromCompany).toBe(true)

        expect(await undo()).toBe(true)
        expect(api.restoreCompensationInto).toHaveBeenCalledExactlyOnceWith(
            { stepId: 's', fromCompany: false },
            'pay',
        )
        expect(stepNow().compensation?.id).toBe('pay')
        expect(stepNow().compensationFromCompany).toBe(false)

        expect(await redo()).toBe(true)
        expect(api.saveApplicationTrackerStatusWithPay).toHaveBeenLastCalledWith(
            expect.objectContaining({ id: 's' }),
            null,
        )
        expect(stepNow().compensation).toBe(null)
    })

    it('records the removal even if the store update after the save fails', async () => {
        const { step } = stepWithPay(buildCompensation({ id: 'pay' }))
        api.saveApplicationTrackerStatusWithPay.mockResolvedValue({
            owner: { ...step, compensation: null, eventDate: new Date(2001, 0, 1) },
            removedCompensationId: 'pay',
        })
        api.getApplicationTracker.mockRejectedValue(new Error('db down'))

        await expect(
            useApplicationStore().setApplicationTrackerStatusPay('t', step, null, true),
        ).rejects.toThrow('db down')

        expect(await undo()).toBe(true)
        expect(api.restoreCompensationInto).toHaveBeenCalledExactlyOnceWith(
            { stepId: 's', fromCompany: false },
            'pay',
        )
    })

    it('undo is refused once the step is gone, deleting nothing itself', async () => {
        const { applicationStore, step } = stepWithPay(buildCompensation({ id: 'pay' }))
        await applicationStore.setApplicationTrackerStatusPay('t', step, null, true)
        api.restoreCompensationInto.mockRejectedValue(new Error('No step'))

        expect(await undo()).toBe(false)
        expect(api.updateApplicationTrackerStatus).not.toHaveBeenCalled()
        expect(api.deleteCompensation).not.toHaveBeenCalled()
    })
})

describe('adding an application with a new company', () => {
    it('one undo deletes the application and then its company; redo brings both back', async () => {
        const { applicationStore } = storeWith([], { panes: [], recent: [], preview: null })
        const company = buildCompany({ id: 'made', name: 'Made Co' })
        const tracker = buildApplicationTracker({ id: 'n', jobSearchId: search.id })
        tracker.jobListing = { ...tracker.jobListing, company }
        api.createApplication.mockResolvedValue('n')
        api.getApplicationTracker.mockImplementation(() => Promise.resolve({ ...tracker }))
        api.getAllCompanies.mockResolvedValue([company])
        api.resolveCompanyLogo.mockResolvedValue(company)
        api.deleteApplicationTracker.mockResolvedValue(true)
        api.deleteCompany.mockResolvedValue({
            movedTo: null,
            companyListingIds: [],
            hirerListingIds: [],
            companyLocationIds: {},
        })
        api.restoreCompany.mockResolvedValue(true)
        api.getCompany.mockResolvedValue(company)
        api.restoreApplicationTracker.mockResolvedValue(true)
        const newCompany = {
            name: 'Made Co',
            url: 'https://made.example',
            description: null,
            phone: null,
            reviewsUrl: null,
            reviewsRating: null,
        }

        await undoBatch((record) =>
            applicationStore.createApplication(
                inputOf(tracker.jobListing) as never,
                null,
                { newCompany },
                record,
            ),
        )
        expect(api.createApplication).toHaveBeenCalledWith(expect.objectContaining({ newCompany }))
        expect(useCompanyStore().companies.map((c) => c.id)).toEqual(['made'])
        expect(api.resolveCompanyLogo).toHaveBeenCalledExactlyOnceWith('made')

        expect(await undo()).toBe(true)
        const order = [
            api.deleteApplicationTracker.mock.invocationCallOrder[0],
            api.deleteCompany.mock.invocationCallOrder[0],
        ]
        expect(order[0]).toBeLessThan(order[1])
        expect(api.deleteCompany).toHaveBeenCalledWith('made', null, true)

        expect(await redo()).toBe(true)
        expect(api.restoreCompany).toHaveBeenCalledWith('made', null)
        expect(api.restoreApplicationTracker).toHaveBeenCalledWith('n')
    })
})

describe('resetting the status options', () => {
    it('undo brings the old list back and deletes the defaults, and redo swaps again', async () => {
        const old = [buildApplicationStatusOption(), buildApplicationStatusOption()]
        const defaults = [buildApplicationStatusOption()]
        const settingsStore = useSettingsStore()
        // The store's list is stale: what comes back is what the reset says it replaced.
        settingsStore.applicationStatusOptions = [buildApplicationStatusOption()]
        api.resetApplicationStatusOptions.mockResolvedValue({
            options: defaults,
            replaced: old.map((o) => o.id),
        })
        api.swapApplicationStatusOptions.mockResolvedValue(old)

        await settingsStore.resetApplicationStatusOptions()

        expect(await undo()).toBe(true)
        expect(api.swapApplicationStatusOptions).toHaveBeenCalledExactlyOnceWith(
            old.map((o) => o.id),
            [defaults[0].id],
        )
        expect(settingsStore.applicationStatusOptions).toEqual(old)

        api.swapApplicationStatusOptions.mockResolvedValue(defaults)
        expect(await redo()).toBe(true)
        expect(api.swapApplicationStatusOptions).toHaveBeenLastCalledWith(
            [defaults[0].id],
            old.map((o) => o.id),
        )
        expect(settingsStore.applicationStatusOptions).toEqual(defaults)
    })

    it('a failed undo leaves the list as it was', async () => {
        const [old, fresh] = [buildApplicationStatusOption(), buildApplicationStatusOption()]
        const settingsStore = useSettingsStore()
        api.resetApplicationStatusOptions.mockResolvedValue({
            options: [fresh],
            replaced: [old.id],
        })
        api.swapApplicationStatusOptions.mockRejectedValue(new Error('db down'))

        await settingsStore.resetApplicationStatusOptions()

        expect(await undo()).toBe(false)
        expect(settingsStore.applicationStatusOptions).toEqual([fresh])
    })
})

describe('deleting a status option', () => {
    it('records the undo even when the reload after it fails', async () => {
        const option = buildApplicationStatusOption()
        const settingsStore = useSettingsStore()
        api.deleteApplicationStatusOption.mockResolvedValue(true)
        api.restoreApplicationStatusOption.mockResolvedValue(true)
        api.getAllApplicationStatusOptions
            .mockRejectedValueOnce(new Error('db down'))
            .mockResolvedValue([option])

        await expect(settingsStore.deleteApplicationStatusOption(option.id)).rejects.toThrow()

        expect(await undo()).toBe(true)
        expect(api.restoreApplicationStatusOption).toHaveBeenCalledExactlyOnceWith(option.id)
    })
})
