// What the stores re-read for a `data:changed` push (sc-351): the ids it names,
// plus whatever they hold that shows a changed company or contact. Trackers join
// their search and company from those stores (sc-357), so neither re-reads one.
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import type { ApplicationTracker, Contact, TrackerParts, WorkExperience } from '../../../src/models'
import { useAppStore } from '../../../src/store/app'
import { useApplicationStore } from '../../../src/store/applications'
import { useCompanyStore } from '../../../src/store/companies'
import { useJobSearchStore } from '../../../src/store/jobSearches'
import { useJournalStore } from '../../../src/store/journal'
import { useSettingsStore } from '../../../src/store/settings'
import { useUserStore } from '../../../src/store/user'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { fakeApi, type FakeApi } from '../helpers/api'
import {
    buildApplicationContact,
    buildApplicationDocument,
    buildApplicationProCon,
    buildApplicationQuestion,
    buildApplicationStatusOption,
    buildApplicationTracker,
    buildApplicationTrackerStatus,
    buildCompany,
    buildCompensation,
    buildContact,
    buildDeviceSettings,
    buildJobListing,
    buildJobSearch,
    buildJournalEntry,
    buildSkill,
    buildUser,
    buildWorkExperience,
    buildWorkExperienceReference,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { seedApplicationTrackers } from '../helpers/applications'

usePiniaPerTest()

let api: FakeApi
beforeEach(() => {
    api = fakeApi()
    useAppStore().initialized = true
})

const apply = (changes: Parameters<ReturnType<typeof useAppStore>['applyChanges']>[0]) =>
    useAppStore().applyChanges(changes)

/** Re-reads by id answer from `rows`; an id not there reads as gone. */
function readsFrom<T extends { id: string }>(rows: T[]) {
    return (id: string) => Promise.resolve(rows.find((r) => r.id === id) ?? null)
}

function holdTrackers(trackers: ApplicationTracker[]) {
    const store = useApplicationStore()
    seedApplicationTrackers(trackers)
    return store
}

function holdJournal(experiences: WorkExperience[], contacts: Contact[] = []) {
    const store = useJournalStore()
    store.workExperiences = experiences
    store.contacts = contacts
    return store
}

const calls = (mock: { mock: { calls: unknown[][] } }) => mock.mock.calls.map((c) => c[0])

describe('a tracker id', () => {
    it('swaps in the re-read tracker and its listing', async () => {
        const tracker = buildApplicationTracker()
        const reread = { ...tracker, jobListing: { ...tracker.jobListing, jobTitle: 'Renamed' } }
        const store = holdTrackers([tracker])
        api.getApplicationTracker.mockImplementation(readsFrom([reread]))

        await apply({ applicationTracker: [tracker.id] })

        expect(store.applicationTrackers.map((t) => t.jobListing.jobTitle)).toEqual(['Renamed'])
    })

    it('adds a tracker the store did not hold', async () => {
        const added = buildApplicationTracker()
        const store = holdTrackers([])
        useJobSearchStore().jobSearches = [buildJobSearch({ id: added.jobSearchId })]
        api.getApplicationTracker.mockImplementation(readsFrom([added]))

        await apply({ applicationTracker: [added.id] })

        expect(store.applicationTrackers.map((t) => t.id)).toEqual([added.id])
        expect(Object.keys(store.listings)).toEqual([added.jobListing.id])
    })

    it('drops a tracker the api no longer returns, with its listing', async () => {
        const [gone, kept] = [buildApplicationTracker(), buildApplicationTracker()]
        const store = holdTrackers([gone, kept])
        api.getApplicationTracker.mockResolvedValue(null)

        await apply({ applicationTracker: [gone.id] })

        expect(store.applicationTrackers.map((t) => t.id)).toEqual([kept.id])
        expect(Object.keys(store.listings)).toEqual([kept.jobListing.id])
    })

    it('reads every tracker once past 25, instead of one read each', async () => {
        const search = buildJobSearch()
        const trackers = Array.from({ length: 26 }, () =>
            buildApplicationTracker({ jobSearchId: search.id }),
        )
        api.getAllApplicationTrackers.mockResolvedValue(trackers)
        const store = holdTrackers([])
        useJobSearchStore().jobSearches = [search]

        await apply({ applicationTracker: trackers.map((t) => t.id) })

        expect(api.getApplicationTracker).not.toHaveBeenCalled()
        expect(api.getAllApplicationTrackers).toHaveBeenCalledOnce()
        expect(store.applicationTrackers).toHaveLength(26)
    })
})

describe("a tracker's part ids (sc-451)", () => {
    /** A tracker with one of each part, held, and its joined view before the push. */
    function heldTracker() {
        const tracker = buildApplicationTracker({
            statuses: [
                buildApplicationTrackerStatus({ compensation: buildCompensation() }),
                buildApplicationTrackerStatus(),
            ],
            prosCons: [buildApplicationProCon()],
            questions: [buildApplicationQuestion()],
            documents: [buildApplicationDocument()],
            contacts: [buildApplicationContact()],
        })
        const store = holdTrackers([tracker])
        return {
            tracker,
            store,
            before: store.applicationTrackers[0],
            row: store.trackers[tracker.id],
        }
    }

    /** What main answers: `rows` as read, in lists that are the tracker's, or `lists`. */
    function partsRead(
        trackerId: string,
        rows: TrackerParts['rows'],
        lists: TrackerParts['lists'][string] = {},
        stepsUpdated: Date | null = null,
    ) {
        const asked = Object.fromEntries(
            Object.entries(rows).map(([k, r]) => [k, r.map((x) => x.id)]),
        )
        api.getApplicationTrackerParts.mockResolvedValue({
            lists: { [trackerId]: { ...asked, ...lists } },
            rows,
            stepsUpdated: { [trackerId]: stepsUpdated },
        })
    }

    it('swaps in only the changed row; the tracker row and its other lists keep their identity', async () => {
        const { tracker, store, before, row } = heldTracker()
        const [step, other] = tracker.statuses
        const renamed = { ...structuredClone(step), title: 'Panel' }
        partsRead(tracker.id, { statuses: [renamed] }, { statuses: [step.id, other.id] })

        await apply({ applicationTrackerStatus: [step.id] })

        const now = store.applicationTrackers[0]
        expect(api.getApplicationTracker).not.toHaveBeenCalled()
        expect(api.getApplicationTrackerParts).toHaveBeenCalledWith({ statuses: [step.id] })
        expect(now.statuses.map((s) => s.title)).toEqual(['Panel', other.title])
        expect(now.statuses[1]).toBe(before.statuses[1])
        expect(now.statuses[0].compensation).toBe(before.statuses[0].compensation)
        expect(store.trackers[tracker.id]).toBe(row)
        expect(now.jobListing).toBe(before.jobListing)
        for (const list of ['prosCons', 'questions', 'documents', 'contacts'] as const)
            expect(now[list]).toBe(before[list])
    })

    it("takes the tracker's new step date, as the steps carry no stamps (sc-731)", async () => {
        const { tracker, store, before } = heldTracker()
        const [step, other] = tracker.statuses
        const written = new Date(2026, 5, 1)
        partsRead(tracker.id, { statuses: [step] }, { statuses: [step.id, other.id] }, written)

        await apply({ applicationTrackerStatus: [step.id] })

        const now = store.applicationTrackers[0]
        expect(now.stepsUpdated).toEqual(written)
        expect(now.statuses).toBe(before.statuses)
    })

    it("adds a new row where the api's list puts it", async () => {
        const { tracker, store, before } = heldTracker()
        const added = buildApplicationQuestion()
        const [held] = tracker.questions
        partsRead(tracker.id, { questions: [added] }, { questions: [added.id, held.id] })

        await apply({ applicationQuestion: [added.id] })

        const now = store.applicationTrackers[0]
        expect(now.questions.map((q) => q.id)).toEqual([added.id, held.id])
        expect(now.questions[1]).toBe(before.questions[0])
        expect(now.prosCons).toBe(before.prosCons)
    })

    it('drops a row the list no longer has, a step with its package', async () => {
        const { tracker, store } = heldTracker()
        const [gone, kept] = tracker.statuses
        partsRead(tracker.id, { statuses: [] }, { statuses: [kept.id] })

        await apply({ applicationTrackerStatus: [gone.id] })

        expect(store.applicationTrackers[0].statuses.map((s) => s.id)).toEqual([kept.id])
        expect(store.steps[gone.id]).toBeUndefined()
        expect(store.pay[gone.compensation!.id]).toBeUndefined()
    })

    it('leaves alone a tracker the same push re-reads whole', async () => {
        const { tracker, store } = heldTracker()
        const [step] = tracker.statuses
        api.getApplicationTracker.mockImplementation(readsFrom([tracker]))
        partsRead(tracker.id, { statuses: [{ ...step, title: 'Stale' }] })

        await apply({ applicationTracker: [tracker.id], applicationTrackerStatus: [step.id] })

        expect(store.applicationTrackers[0].statuses[0].title).toBe(step.title)
    })

    it('re-reads a listing alone, keeping the tracker row and its lists', async () => {
        const { tracker, store, before, row } = heldTracker()
        api.getJobListing.mockResolvedValue({
            ...structuredClone(tracker.jobListing),
            jobTitle: 'Renamed',
        })

        await apply({ jobListing: [tracker.jobListing.id] })

        const now = store.applicationTrackers[0]
        expect(api.getApplicationTracker).not.toHaveBeenCalled()
        expect(api.getApplicationTrackerParts).not.toHaveBeenCalled()
        expect(now.jobListing.jobTitle).toBe('Renamed')
        expect(store.trackers[tracker.id]).toBe(row)
        expect(now.statuses).toBe(before.statuses)
    })
})

describe('a company id', () => {
    it('re-reads the company and the journal rows showing it; trackers show it with no re-read', async () => {
        const company = buildCompany()
        const other = buildCompany()
        const atCompany = buildApplicationTracker({ jobListing: buildJobListing({ company }) })
        const hiredBy = buildApplicationTracker({
            jobListing: buildJobListing({ company: other, hirer: company }),
        })
        const elsewhere = buildApplicationTracker({
            jobListing: buildJobListing({ company: other }),
        })
        holdTrackers([atCompany, hiredBy, elsewhere])
        const contactThere = buildContact({ company })
        const contactElsewhere = buildContact({ company: other })
        const workedThere = buildWorkExperience({ company })
        const referenceThere = buildWorkExperience({
            company: other,
            references: [buildWorkExperienceReference({ contact: contactThere })],
        })
        const unrelated = buildWorkExperience({ company: other })
        holdJournal([workedThere, referenceThere, unrelated], [contactThere, contactElsewhere])
        useCompanyStore().companies = [company, other]
        api.getCompany.mockImplementation(readsFrom([{ ...company, name: 'Renamed' }]))
        api.getWorkExperience.mockImplementation(readsFrom([workedThere, referenceThere]))
        api.getContact.mockImplementation(readsFrom([contactThere]))

        await apply({ company: [company.id] })

        expect(useCompanyStore().companies.map((c) => c.name)).toEqual(['Renamed', other.name])
        expect(api.getApplicationTracker).not.toHaveBeenCalled()
        const shown = useApplicationStore().trackerById
        expect(shown.get(atCompany.id)?.jobListing.company?.name).toBe('Renamed')
        expect(shown.get(hiredBy.id)?.jobListing.hirer?.name).toBe('Renamed')
        expect(shown.get(elsewhere.id)?.jobListing.company?.name).toBe(other.name)
        expect(calls(api.getWorkExperience)).toEqual([workedThere.id, referenceThere.id])
        expect(calls(api.getContact)).toEqual([contactThere.id])
    })

    it('coming back shows again on the contacts, references, jobs and listings the push names', async () => {
        const company = buildCompany()
        const contact = buildContact({ company: null })
        const job = buildWorkExperience({ company: null })
        const reference = buildWorkExperienceReference({ contact })
        const referencedOn = buildWorkExperience({ references: [reference] })
        const tracker = buildApplicationTracker({ jobListing: buildJobListing({ company: null }) })
        holdTrackers([tracker])
        holdJournal([job, referencedOn], [contact])
        api.getCompany.mockImplementation(readsFrom([company]))
        api.getContact.mockImplementation(readsFrom([{ ...contact, company }]))
        api.getWorkExperience.mockImplementation(
            readsFrom([
                { ...job, company },
                {
                    ...referencedOn,
                    references: [{ ...reference, contact: { ...contact, company } }],
                },
            ]),
        )
        api.getJobListing.mockImplementation(readsFrom([{ ...tracker.jobListing, company }]))

        await apply({
            company: [company.id],
            contact: [contact.id],
            workExperience: [job.id],
            jobListing: [tracker.jobListing.id],
        })

        const journal = useJournalStore()
        expect(journal.contacts[0].company?.id).toBe(company.id)
        expect(journal.workExperiences[0].company?.id).toBe(company.id)
        expect(journal.workExperiences[1].references[0].contact.company?.id).toBe(company.id)
        expect(useApplicationStore().applicationTrackers[0].jobListing.company?.id).toBe(company.id)
    })

    it('drops a company the api no longer returns', async () => {
        const [gone, kept] = [buildCompany(), buildCompany()]
        useCompanyStore().companies = [gone, kept]
        api.getCompany.mockResolvedValue(null)

        await apply({ company: [gone.id] })

        expect(useCompanyStore().companies).toEqual([kept])
    })
})

describe('a job search id', () => {
    it('re-reads the search and leaves its trackers alone', async () => {
        const search = buildJobSearch({ name: 'Old' })
        const inSearch = buildApplicationTracker({ jobSearchId: search.id })
        useJobSearchStore().jobSearches = [search]
        holdTrackers([inSearch])
        const held = useApplicationStore().applicationTrackers[0]
        api.getJobSearch.mockImplementation(readsFrom([{ ...search, name: 'New' }]))

        await apply({ jobSearch: [search.id] })

        expect(useJobSearchStore().jobSearches.map((s) => s.name)).toEqual(['New'])
        expect(api.getApplicationTracker).not.toHaveBeenCalled()
        // A tracker holds only the search's id, so a rename gives it no new identity (sc-475).
        expect(useApplicationStore().applicationTrackers[0]).toBe(held)
    })
})

describe('a contact id', () => {
    it('re-reads the contact and the jobs listing it as a reference', async () => {
        const contact = buildContact()
        const references = buildWorkExperience({
            references: [buildWorkExperienceReference({ contact })],
        })
        const unrelated = buildWorkExperience()
        holdJournal([references, unrelated], [contact])
        api.getContact.mockImplementation(readsFrom([{ ...contact, firstName: 'Renamed' }]))
        api.getWorkExperience.mockImplementation(readsFrom([references]))

        await apply({ contact: [contact.id] })

        expect(useJournalStore().contacts.map((c) => c.firstName)).toEqual(['Renamed'])
        expect(calls(api.getWorkExperience)).toEqual([references.id])
        expect(api.getApplicationTracker).not.toHaveBeenCalled()
    })

    it("drops a deleted contact's application links with it, before the links' own re-read lands", async () => {
        const contact = buildContact()
        const trackerId = crypto.randomUUID()
        const link = buildApplicationContact({
            applicationTrackerId: trackerId,
            contactId: contact.id,
        })
        const store = holdTrackers([buildApplicationTracker({ id: trackerId, contacts: [link] })])
        holdJournal([], [contact])
        api.getContact.mockResolvedValue(null)
        let landParts: (parts: TrackerParts) => void = () => {}
        api.getApplicationTrackerParts.mockReturnValue(
            new Promise<TrackerParts>((resolve) => (landParts = resolve)),
        )

        const applied = apply({ contact: [contact.id], applicationContact: [link.id] })
        await flushPromises()

        expect(useJournalStore().contacts).toEqual([])
        expect(store.applicationTrackers[0].contacts).toEqual([])
        landParts({
            lists: { [trackerId]: { contacts: [] } },
            rows: {},
            stepsUpdated: { [trackerId]: null },
        })
        await applied
        expect(store.applicationTrackers[0].contacts).toEqual([])
    })
})

// As trackers past 25: a push naming that many rows of a list reads the list once instead.
describe('more than 25 ids of one list', () => {
    const many = <T>(build: () => T) => Array.from({ length: 26 }, build)
    const idsOf = (rows: { id: string }[]) => rows.map((r) => r.id)

    it('reads every company once, keeping the unchanged ones and dropping those gone', async () => {
        const companies = many(() => buildCompany())
        const [renamed, gone, ...rest] = companies
        const store = useCompanyStore()
        store.companies = companies
        const held = store.companies[2]
        api.getAllCompanies.mockResolvedValue(
            structuredClone([{ ...renamed, name: 'Renamed' }, ...rest]),
        )

        await apply({ company: idsOf(companies) })

        expect(api.getCompany).not.toHaveBeenCalled()
        expect(api.getAllCompanies).toHaveBeenCalledOnce()
        expect(idsOf(store.companies)).toEqual(idsOf([renamed, ...rest]))
        expect(store.companies.some((c) => c.id === gone.id)).toBe(false)
        expect(store.companies[0].name).toBe('Renamed')
        expect(store.companies[1]).toBe(held)
    })

    it('reads every job search once', async () => {
        const searches = many(() => buildJobSearch())
        const store = useJobSearchStore()
        store.jobSearches = searches.slice(1)
        const held = store.jobSearches[0]
        api.getAllJobSearches.mockResolvedValue(structuredClone(searches))

        await apply({ jobSearch: idsOf(searches) })

        expect(api.getJobSearch).not.toHaveBeenCalled()
        expect(api.getAllJobSearches).toHaveBeenCalledOnce()
        expect(idsOf(store.jobSearches)).toEqual(idsOf(searches))
        expect(store.jobSearches[1]).toBe(held)
    })

    it('reads every experience once, and an entry moved onto one leaves the stand-alone list', async () => {
        const moved = buildJournalEntry({ workExperienceId: null })
        const stays = buildJournalEntry({ workExperienceId: null })
        const experiences = many(() => buildWorkExperience())
        const store = holdJournal(experiences)
        store.standaloneEntries = [moved, stays]
        const held = store.workExperiences[1]
        const [joined, ...rest] = experiences
        api.getJournalEntryTypes.mockResolvedValue([])
        api.getAllWorkExperiences.mockResolvedValue(
            structuredClone([
                { ...joined, entries: [{ ...moved, workExperienceId: joined.id }] },
                ...rest,
            ]),
        )

        await apply({ workExperience: idsOf(experiences) })

        expect(api.getWorkExperience).not.toHaveBeenCalled()
        expect(api.getAllWorkExperiences).toHaveBeenCalledOnce()
        expect(idsOf(store.workExperiences[0].entries)).toEqual([moved.id])
        expect(idsOf(store.standaloneEntries)).toEqual([stays.id])
        expect(store.workExperiences[1]).toBe(held)
    })

    it("reads every contact once, and a deleted contact's application links go with it", async () => {
        const contacts = many(() => buildContact())
        const [gone, ...rest] = contacts
        const trackerId = crypto.randomUUID()
        const link = buildApplicationContact({
            applicationTrackerId: trackerId,
            contactId: gone.id,
        })
        const trackers = holdTrackers([
            buildApplicationTracker({ id: trackerId, contacts: [link] }),
        ])
        const store = holdJournal([], contacts)
        const held = store.contacts[1]
        api.getAllContacts.mockResolvedValue(structuredClone(rest))

        await apply({ contact: idsOf(contacts) })

        expect(api.getContact).not.toHaveBeenCalled()
        expect(api.getAllContacts).toHaveBeenCalledOnce()
        expect(idsOf(store.contacts)).toEqual(idsOf(rest))
        expect(store.contacts[0]).toBe(held)
        expect(trackers.applicationTrackers[0].contacts).toEqual([])
    })

    it('still reads one row each at 25', async () => {
        const companies = Array.from({ length: 25 }, () => buildCompany())
        useCompanyStore().companies = companies
        api.getCompany.mockImplementation(readsFrom(companies))

        await apply({ company: idsOf(companies) })

        expect(api.getCompany).toHaveBeenCalledTimes(25)
        expect(api.getAllCompanies).not.toHaveBeenCalled()
    })
})

describe('a journal entry moved by another writer (sc-376)', () => {
    beforeEach(() => {
        api.getJournalEntryTypes.mockResolvedValue([])
    })

    it('onto a job leaves the stand-alone list', async () => {
        const entry = buildJournalEntry({ workExperienceId: null })
        const job = buildWorkExperience({ entries: [] })
        const store = holdJournal([job])
        store.standaloneEntries = [entry]
        const moved = { ...entry, workExperienceId: job.id }
        api.getWorkExperience.mockResolvedValue({ ...job, entries: [moved] })

        await apply({ workExperience: [job.id] })

        expect(store.standaloneEntries).toEqual([])
        expect(store.workExperiences[0].entries).toEqual([moved])
    })

    it('off a job leaves that job', async () => {
        const entry = buildJournalEntry()
        const job = buildWorkExperience({ entries: [entry] })
        const bystander = buildWorkExperience({ entries: [buildJournalEntry()] })
        const store = holdJournal([job, bystander])
        const moved = { ...entry, workExperienceId: null }
        api.getStandaloneJournalEntries.mockResolvedValue([moved])

        await apply({ journalEntry: [entry.id] })

        expect(store.standaloneEntries).toEqual([moved])
        expect(store.workExperiences[0].entries).toEqual([])
        expect(store.workExperiences[1].entries).toEqual(bystander.entries)
    })

    it('from one job to another leaves the first', async () => {
        const entry = buildJournalEntry()
        const [from, to] = [buildWorkExperience({ entries: [entry] }), buildWorkExperience()]
        const store = holdJournal([from, to])
        api.getWorkExperience.mockResolvedValue({ ...to, entries: [entry] })

        await apply({ workExperience: [to.id] })

        expect(store.workExperiences[0].entries).toEqual([])
        expect(store.workExperiences[1].entries).toEqual([entry])
    })
})

describe('the small lists', () => {
    const LIST_READS = [
        'getUser',
        'getAllApplicationStatusOptions',
        'getAllProConRules',
        'getAllSkills',
        'getAllEducation',
        'getAllCertifications',
        'getAllAwards',
        'getJournalEntryTypes',
        'getStandaloneJournalEntries',
    ] as const

    beforeEach(() => {
        api.getUser.mockResolvedValue(buildUser())
        for (const read of LIST_READS.slice(1)) api[read].mockResolvedValue([] as never)
    })

    const listsRead = () => LIST_READS.filter((read) => api[read].mock.calls.length > 0)

    it.each([
        ['user', ['getUser']],
        ['applicationStatusOption', ['getAllApplicationStatusOptions']],
        ['proConRule', ['getAllProConRules']],
        ['skill', ['getAllSkills']],
        ['education', ['getAllEducation']],
        ['certification', ['getAllCertifications']],
        ['award', ['getAllAwards']],
        ['workExperience', ['getJournalEntryTypes']],
        ['journalEntry', ['getJournalEntryTypes', 'getStandaloneJournalEntries']],
    ] as const)('%s reloads only its own', async (table, expected) => {
        api.getWorkExperience.mockResolvedValue(null)

        await apply({ [table]: ['x'] })

        expect(listsRead()).toEqual(expected)
    })

    it('a tracker reloads none of them', async () => {
        api.getApplicationTracker.mockResolvedValue(null)

        await apply({ applicationTracker: ['x'] })

        expect(listsRead()).toEqual([])
    })
})

describe('the singleton rows', () => {
    // The CLI's `searches use` writes this row while the window is open.
    it("re-read this machine's settings when a push names them, and leave the user", async () => {
        useDeviceSettingsStore().settings = buildDeviceSettings({ activeJobSearchId: null })
        const moved = buildDeviceSettings({ activeJobSearchId: 'search' })
        api.getDeviceSettings.mockResolvedValue(moved)

        await apply({ deviceSettings: [moved.id] })

        expect(useDeviceSettingsStore().settings?.activeJobSearchId).toBe('search')
        expect(api.getUser).not.toHaveBeenCalled()
    })
})

describe('a re-read that matches', () => {
    it('keeps the objects the stores already hold', async () => {
        const tracker = buildApplicationTracker()
        const user = buildUser()
        const device = buildDeviceSettings()
        const option = buildApplicationStatusOption()
        const skill = buildSkill()
        holdTrackers([tracker])
        useUserStore().user = user
        useDeviceSettingsStore().settings = device
        useSettingsStore().applicationStatusOptions = [option]
        useJournalStore().skills = [skill]
        const before = {
            tracker: useApplicationStore().applicationTrackers[0],
            user: useUserStore().user,
            device: useDeviceSettingsStore().settings,
            options: useSettingsStore().applicationStatusOptions,
            skills: useJournalStore().skills,
        }
        api.getApplicationTracker.mockResolvedValue(structuredClone(tracker))
        api.getUser.mockResolvedValue(structuredClone(user))
        api.getDeviceSettings.mockResolvedValue(structuredClone(device))
        api.getAllApplicationStatusOptions.mockResolvedValue([structuredClone(option)])
        api.getAllSkills.mockResolvedValue([structuredClone(skill)])

        await apply({
            applicationTracker: [tracker.id],
            user: [user.id],
            deviceSettings: [device.id],
            applicationStatusOption: [option.id],
            skill: [skill.id],
        })

        expect(useApplicationStore().applicationTrackers[0]).toBe(before.tracker)
        expect(useUserStore().user).toBe(before.user)
        expect(useDeviceSettingsStore().settings).toBe(before.device)
        expect(useSettingsStore().applicationStatusOptions).toBe(before.options)
        expect(useJournalStore().skills).toBe(before.skills)
    })

    it('gives only the changed part a new identity', async () => {
        const tracker = buildApplicationTracker()
        holdTrackers([tracker])
        const held = useApplicationStore().applicationTrackers[0]
        api.getApplicationTracker.mockResolvedValue({
            ...structuredClone(tracker),
            jobListing: { ...structuredClone(tracker.jobListing), jobTitle: 'Renamed' },
        })

        await apply({ applicationTracker: [tracker.id] })

        const now = useApplicationStore().applicationTrackers[0]
        expect(now).not.toBe(held)
        expect(now.jobListing).not.toBe(held.jobListing)
        expect(now.statuses).toBe(held.statuses)
    })
})

describe('order', () => {
    it('runs a push that arrives mid-apply after it, merged with any others', async () => {
        const [a, b, c] = [
            buildApplicationTracker(),
            buildApplicationTracker(),
            buildApplicationTracker(),
        ]
        holdTrackers([a, b, c])
        const gates = new Map<string, () => void>()
        api.getApplicationTracker.mockImplementation(async (id) => {
            if (id !== c.id) await new Promise<void>((resolve) => gates.set(id, resolve))
            return [a, b, c].find((t) => t.id === id) ?? null
        })

        const first = apply({ applicationTracker: [a.id] })
        await flushPromises()
        const later = [apply({ applicationTracker: [b.id] }), apply({ applicationTracker: [c.id] })]
        await flushPromises()
        expect(calls(api.getApplicationTracker)).toEqual([a.id])

        gates.get(a.id)!()
        await flushPromises()
        // c is read while b is still waiting: one run for both.
        expect(calls(api.getApplicationTracker)).toEqual([a.id, b.id, c.id])

        gates.get(b.id)!()
        await Promise.all([first, ...later])
    })

    it('a failed apply does not stop the next', async () => {
        const tracker = buildApplicationTracker()
        holdTrackers([tracker])
        api.getApplicationTracker.mockRejectedValueOnce(new Error('db down'))
        api.getApplicationTracker.mockResolvedValue(tracker)

        await expect(apply({ applicationTracker: [tracker.id] })).rejects.toThrow('db down')
        await apply({ applicationTracker: [tracker.id] })

        expect(api.getApplicationTracker).toHaveBeenCalledTimes(2)
    })
})

describe('before the first load', () => {
    beforeEach(() => {
        useAppStore().initialized = false
        api.getUser.mockResolvedValue(buildUser())
        for (const read of [
            'getAllJobSearches',
            'getAllCompanies',
            'getAllApplicationTrackers',
            'getAllApplicationStatusOptions',
            'getAllProConRules',
            'getAllWorkExperiences',
            'getAllContacts',
            'getJournalEntryTypes',
            'getAllSkills',
            'getAllEducation',
            'getAllCertifications',
            'getAllAwards',
        ] as const)
            api[read].mockResolvedValue([] as never)
    })

    it('holds pushes, then applies them together once it lands', async () => {
        const search = buildJobSearch()
        const [a, b] = [
            buildApplicationTracker({ jobSearchId: search.id }),
            buildApplicationTracker({ jobSearchId: search.id }),
        ]
        api.getApplicationTracker.mockImplementation(readsFrom([a, b]))
        api.getAllJobSearches.mockResolvedValue([search])

        await apply({ applicationTracker: [a.id] })
        await apply({ applicationTracker: [b.id] })
        expect(api.getApplicationTracker).not.toHaveBeenCalled()

        await useAppStore().initStore()
        await flushPromises()

        expect(calls(api.getApplicationTracker)).toEqual([a.id, b.id])
        expect(useApplicationStore().applicationTrackers.map((t) => t.id)).toEqual([a.id, b.id])
    })

    it('applies nothing after the load when nothing came in', async () => {
        await useAppStore().initStore()
        await flushPromises()

        expect(api.getApplicationTracker).not.toHaveBeenCalled()
    })
})
