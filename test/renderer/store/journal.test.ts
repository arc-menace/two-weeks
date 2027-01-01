// The work journal: experiences with their hydrated entries and references,
// contacts, and the entry-type suggestions. Several actions patch the nested
// copies in place instead of refetching, so each needs to land the change in
// every place the data is held and leave the rest alone.
import { beforeEach, describe, expect, it } from 'vitest'
import type { UndoEntry } from '../../../src/composables/undo'
import type { NewJournalEntry, NewWorkExperience } from '../../../src/models'
import { useApplicationStore } from '../../../src/store/applications'
import { useJournalStore } from '../../../src/store/journal'
import { fakeApi, type FakeApi } from '../helpers/api'
import { seedApplicationTrackers } from '../helpers/applications'
import {
    buildApplicationContact,
    buildApplicationTracker,
    buildAward,
    buildCertification,
    buildContact,
    buildEducation,
    buildJournalEntry,
    buildSkill,
    buildWorkExperience,
    buildWorkExperienceReference,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let api: FakeApi
beforeEach(() => {
    api = fakeApi()
})

const titles = (items: { title: string }[]) => items.map((i) => i.title)

const newExperience = (overrides: Partial<NewWorkExperience> = {}): NewWorkExperience => ({
    companyId: null,
    title: 'Engineer',
    description: null,
    startMonth: null,
    endMonth: null,
    tags: [],
    ...overrides,
})

const newEntry = (overrides: Partial<NewJournalEntry> = {}): NewJournalEntry => ({
    workExperienceId: null,
    type: 'project',
    title: 'Shipped',
    description: null,
    startMonth: null,
    endMonth: null,
    keyMetrics: [],
    tags: [],
    ...overrides,
})

describe('loadJournal', () => {
    it('replaces experiences, stand-alone entries, contacts, entry types, education and certifications', async () => {
        const experiences = [buildWorkExperience()]
        const standalone = [buildJournalEntry({ workExperienceId: null })]
        api.getStandaloneJournalEntries.mockResolvedValue(standalone)
        const contacts = [buildContact()]
        const education = [buildEducation()]
        const certifications = [buildCertification()]
        api.getAllWorkExperiences.mockResolvedValue(experiences)
        api.getAllContacts.mockResolvedValue(contacts)
        api.getJournalEntryTypes.mockResolvedValue(['project'])
        api.getAllEducation.mockResolvedValue(education)
        api.getAllCertifications.mockResolvedValue(certifications)
        const journalStore = useJournalStore()
        journalStore.workExperiences = [buildWorkExperience()]
        journalStore.contacts = [buildContact()]
        journalStore.journalEntryTypes = ['old']
        journalStore.education = [buildEducation()]

        await journalStore.loadJournal()

        expect(journalStore.workExperiences).toEqual(experiences)
        expect(journalStore.standaloneEntries).toEqual(standalone)
        expect(journalStore.contacts).toEqual(contacts)
        expect(journalStore.journalEntryTypes).toEqual(['project'])
        expect(journalStore.education).toEqual(education)
        expect(journalStore.certifications).toEqual(certifications)
    })
})

describe('journal section collapsing', () => {
    it('remembers collapsed keys and forgets them when expanded', () => {
        const journalStore = useJournalStore()

        journalStore.setJournalCollapsed('section:a', true)
        journalStore.setJournalCollapsed('group:b', true)
        expect([...journalStore.journalCollapsed]).toEqual(['section:a', 'group:b'])

        journalStore.setJournalCollapsed('section:a', false)
        expect([...journalStore.journalCollapsed]).toEqual(['group:b'])
    })

    it('collapsing the same key twice keeps one entry, and expanding an unknown key is harmless', () => {
        const journalStore = useJournalStore()

        journalStore.setJournalCollapsed('k', true)
        journalStore.setJournalCollapsed('k', true)
        journalStore.setJournalCollapsed('never-collapsed', false)

        expect([...journalStore.journalCollapsed]).toEqual(['k'])
    })
})

describe('refreshWorkExperience', () => {
    it('swaps a held experience in place', async () => {
        const [a, b, c] = ['A', 'B', 'C'].map((title) => buildWorkExperience({ title }))
        api.getWorkExperience.mockResolvedValue({ ...b, title: 'B2' })
        const journalStore = useJournalStore()
        journalStore.workExperiences = [a, b, c]

        await journalStore.refreshWorkExperience(b.id)

        expect(api.getWorkExperience).toHaveBeenCalledExactlyOnceWith(b.id)
        expect(titles(journalStore.workExperiences)).toEqual(['A', 'B2', 'C'])
    })

    it('appends an experience it does not hold yet', async () => {
        const held = buildWorkExperience({ title: 'Held' })
        const fresh = buildWorkExperience({ title: 'Fresh' })
        api.getWorkExperience.mockResolvedValue(fresh)
        const journalStore = useJournalStore()
        journalStore.workExperiences = [held]

        await journalStore.refreshWorkExperience(fresh.id)

        expect(titles(journalStore.workExperiences)).toEqual(['Held', 'Fresh'])
    })

    it('drops a held experience the api no longer finds', async () => {
        const [a, b] = [buildWorkExperience(), buildWorkExperience()]
        api.getWorkExperience.mockResolvedValue(null)
        const journalStore = useJournalStore()
        journalStore.workExperiences = [a, b]

        await journalStore.refreshWorkExperience(a.id)

        expect(journalStore.workExperiences).toEqual([b])
    })

    it('does nothing when neither side has the experience', async () => {
        const held = buildWorkExperience()
        api.getWorkExperience.mockResolvedValue(null)
        const journalStore = useJournalStore()
        journalStore.workExperiences = [held]

        await journalStore.refreshWorkExperience('unknown')

        expect(journalStore.workExperiences).toEqual([held])
    })

    it('rejects and keeps the list when the read fails', async () => {
        const held = buildWorkExperience()
        api.getWorkExperience.mockRejectedValue(new Error('db down'))
        const journalStore = useJournalStore()
        journalStore.workExperiences = [held]

        await expect(journalStore.refreshWorkExperience(held.id)).rejects.toThrow('db down')

        expect(journalStore.workExperiences).toEqual([held])
    })
})

describe('work experiences', () => {
    it('create reads the new experience back and appends it', async () => {
        const held = buildWorkExperience({ title: 'Held' })
        const created = buildWorkExperience({ title: 'Created' })
        api.createWorkExperience.mockResolvedValue(created.id)
        api.getWorkExperience.mockResolvedValue(created)
        const journalStore = useJournalStore()
        journalStore.workExperiences = [held]
        const input = newExperience({ title: 'Created' })

        const id = await journalStore.createWorkExperience(input)

        expect(id).toBe(created.id)
        expect(api.createWorkExperience).toHaveBeenCalledExactlyOnceWith(input, undefined)
        expect(api.getWorkExperience).toHaveBeenCalledExactlyOnceWith(created.id)
        expect(titles(journalStore.workExperiences)).toEqual(['Held', 'Created'])
    })

    it('create keeps the list when the api call fails', async () => {
        const held = buildWorkExperience()
        api.createWorkExperience.mockRejectedValue(new Error('db down'))
        const journalStore = useJournalStore()
        journalStore.workExperiences = [held]

        await expect(journalStore.createWorkExperience(newExperience())).rejects.toThrow('db down')

        expect(journalStore.workExperiences).toEqual([held])
        expect(api.getWorkExperience).not.toHaveBeenCalled()
    })

    it('update swaps the written row in and returns it', async () => {
        const [a, b] = [buildWorkExperience({ title: 'A' }), buildWorkExperience({ title: 'B' })]
        const written = { ...a, title: 'A2' }
        api.updateWorkExperience.mockResolvedValue(written)
        const journalStore = useJournalStore()
        journalStore.workExperiences = [a, b]
        const input = { ...newExperience({ title: 'A2' }), id: a.id }

        await expect(journalStore.updateWorkExperience(input)).resolves.toEqual(written)

        expect(api.updateWorkExperience).toHaveBeenCalledExactlyOnceWith(input)
        expect(titles(journalStore.workExperiences)).toEqual(['A2', 'B'])
    })

    it('update does not add an experience it does not hold', async () => {
        const held = buildWorkExperience()
        api.updateWorkExperience.mockResolvedValue(buildWorkExperience())
        const journalStore = useJournalStore()
        journalStore.workExperiences = [held]

        await journalStore.updateWorkExperience({ ...newExperience(), id: 'x' })

        expect(journalStore.workExperiences).toEqual([held])
    })

    it('update leaves the experience alone when the api call fails', async () => {
        const held = buildWorkExperience({ title: 'Before' })
        api.updateWorkExperience.mockRejectedValue(new Error('db down'))
        const journalStore = useJournalStore()
        journalStore.workExperiences = [held]

        await expect(
            journalStore.updateWorkExperience({
                ...newExperience({ title: 'After' }),
                id: held.id,
            }),
        ).rejects.toThrow('db down')

        expect(titles(journalStore.workExperiences)).toEqual(['Before'])
    })

    it('delete removes only that experience', async () => {
        const [a, b, c] = [buildWorkExperience(), buildWorkExperience(), buildWorkExperience()]
        const journalStore = useJournalStore()
        journalStore.workExperiences = [a, b, c]

        await journalStore.deleteWorkExperience(b.id)

        expect(api.deleteWorkExperience).toHaveBeenCalledExactlyOnceWith(b.id)
        expect(journalStore.workExperiences).toEqual([a, c])
    })

    it('delete keeps the experience when the api call fails', async () => {
        const held = buildWorkExperience()
        api.deleteWorkExperience.mockRejectedValue(new Error('db down'))
        const journalStore = useJournalStore()
        journalStore.workExperiences = [held]

        await expect(journalStore.deleteWorkExperience(held.id)).rejects.toThrow('db down')

        expect(journalStore.workExperiences).toEqual([held])
    })

    it('create with entries appends the written job, with no re-read, and reloads the types', async () => {
        const held = buildWorkExperience({ title: 'Held' })
        const created = buildWorkExperience({ title: 'Created', entries: [buildJournalEntry()] })
        api.createWorkExperienceWithEntries.mockResolvedValue(created)
        api.getJournalEntryTypes.mockResolvedValue(['project'])
        const journalStore = useJournalStore()
        journalStore.workExperiences = [held]
        const { workExperienceId: _, ...entry } = newEntry()
        const input = { ...newExperience({ title: 'Created' }), entries: [entry] }

        expect(await journalStore.createWorkExperienceWithEntries(input)).toBe(created.id)

        expect(api.createWorkExperienceWithEntries).toHaveBeenCalledExactlyOnceWith(input)
        expect(api.getWorkExperience).not.toHaveBeenCalled()
        expect(titles(journalStore.workExperiences)).toEqual(['Held', 'Created'])
        expect(journalStore.journalEntryTypes).toEqual(['project'])
    })

    it('save with entries swaps the job in and records one undo for its new and removed entries', async () => {
        const removed = buildJournalEntry({ title: 'Removed' })
        const held = buildWorkExperience({ title: 'Held', entries: [removed] })
        const added = buildJournalEntry({ title: 'Added', workExperienceId: held.id })
        const written = { ...held, title: 'Written', entries: [added] }
        api.saveWorkExperienceWithEntries.mockResolvedValue({
            experience: written,
            createdIds: [added.id],
            removedIds: [removed.id],
        })
        api.getJournalEntryTypes.mockResolvedValue([])
        api.deleteJournalEntry.mockResolvedValue(true)
        api.restoreJournalEntry.mockResolvedValue(true)
        api.getWorkExperience.mockResolvedValue(written)
        const journalStore = useJournalStore()
        journalStore.workExperiences = [held]
        const recorded: UndoEntry[] = []

        await journalStore.saveWorkExperienceWithEntries(
            {
                experience: { ...newExperience({ title: 'Written' }), id: held.id },
                created: [],
                updated: [],
                removed: [removed.id],
            },
            (e) => recorded.push(e),
        )

        expect(journalStore.workExperiences).toEqual([written])
        expect(recorded).toHaveLength(1)
        expect(await recorded[0]?.undo()).toBe(true)
        expect(api.deleteJournalEntry).toHaveBeenCalledExactlyOnceWith(added.id)
        expect(api.restoreJournalEntry).toHaveBeenCalledExactlyOnceWith(removed.id)
    })

    it('save with entries records nothing and keeps the job when the api call fails', async () => {
        const held = buildWorkExperience()
        api.saveWorkExperienceWithEntries.mockRejectedValue(new Error('db down'))
        const journalStore = useJournalStore()
        journalStore.workExperiences = [held]
        const recorded: UndoEntry[] = []

        await expect(
            journalStore.saveWorkExperienceWithEntries(
                {
                    experience: { ...newExperience(), id: held.id },
                    created: [],
                    updated: [],
                    removed: [],
                },
                (e) => recorded.push(e),
            ),
        ).rejects.toThrow('db down')

        expect(journalStore.workExperiences).toEqual([held])
        expect(recorded).toEqual([])
    })
})

describe('journal entries', () => {
    it('create refreshes the owning experience and the type suggestions', async () => {
        const experience = buildWorkExperience()
        const entry = buildJournalEntry({ workExperienceId: experience.id })
        api.createJournalEntry.mockResolvedValue(entry.id)
        api.getWorkExperience.mockResolvedValue({ ...experience, entries: [entry] })
        api.getJournalEntryTypes.mockResolvedValue(['project', 'kudos'])
        const journalStore = useJournalStore()
        journalStore.workExperiences = [experience]
        const input = newEntry({ workExperienceId: experience.id, type: 'kudos' })

        const id = await journalStore.createJournalEntry(input)

        expect(id).toBe(entry.id)
        expect(api.createJournalEntry).toHaveBeenCalledExactlyOnceWith(input, undefined)
        expect(journalStore.workExperiences[0].entries).toEqual([entry])
        expect(journalStore.journalEntryTypes).toEqual(['project', 'kudos'])
    })

    it('create for an entry with no job reloads the stand-alone list, not an experience', async () => {
        const entry = buildJournalEntry({ workExperienceId: null })
        api.createJournalEntry.mockResolvedValue(entry.id)
        api.getStandaloneJournalEntries.mockResolvedValue([entry])
        api.getJournalEntryTypes.mockResolvedValue(['project'])
        const journalStore = useJournalStore()

        await journalStore.createJournalEntry(newEntry({ workExperienceId: null }))

        expect(api.getWorkExperience).not.toHaveBeenCalled()
        expect(journalStore.standaloneEntries).toEqual([entry])
        expect(journalStore.journalEntryTypes).toEqual(['project'])
    })

    it('create touches nothing when the api call fails', async () => {
        const experience = buildWorkExperience()
        api.createJournalEntry.mockRejectedValue(new Error('db down'))
        const journalStore = useJournalStore()
        journalStore.workExperiences = [experience]
        journalStore.journalEntryTypes = ['project']

        await expect(
            journalStore.createJournalEntry(newEntry({ workExperienceId: experience.id })),
        ).rejects.toThrow('db down')

        expect(api.getWorkExperience).not.toHaveBeenCalled()
        expect(api.getJournalEntryTypes).not.toHaveBeenCalled()
        expect(journalStore.journalEntryTypes).toEqual(['project'])
    })

    it('update swaps the entry in place and refreshes the type suggestions', async () => {
        const [first, second] = [
            buildJournalEntry({ title: 'First' }),
            buildJournalEntry({ title: 'Second' }),
        ]
        const experience = buildWorkExperience({ entries: [first, second] })
        const written = { ...second, workExperienceId: experience.id, title: 'Second!' }
        api.updateJournalEntry.mockResolvedValue(written)
        api.getJournalEntryTypes.mockResolvedValue(['kudos'])
        const journalStore = useJournalStore()
        journalStore.workExperiences = [experience]

        await expect(
            journalStore.updateJournalEntry({ ...newEntry(), id: second.id }),
        ).resolves.toEqual(written)

        expect(titles(journalStore.workExperiences[0].entries)).toEqual(['First', 'Second!'])
        expect(journalStore.journalEntryTypes).toEqual(['kudos'])
    })

    it('update of an entry that is not held re-reads its experience', async () => {
        const held = buildJournalEntry({ title: 'Held' })
        const experience = buildWorkExperience({ entries: [held] })
        const stranger = buildJournalEntry({ workExperienceId: experience.id, title: 'Stranger' })
        api.updateJournalEntry.mockResolvedValue(stranger)
        api.getWorkExperience.mockResolvedValue({ ...experience, entries: [held, stranger] })
        api.getJournalEntryTypes.mockResolvedValue([])
        const journalStore = useJournalStore()
        journalStore.workExperiences = [experience]

        await journalStore.updateJournalEntry({ ...newEntry(), id: stranger.id })

        expect(api.getWorkExperience).toHaveBeenCalledWith(experience.id)
        expect(titles(journalStore.workExperiences[0].entries)).toEqual(['Held', 'Stranger'])
    })

    it('update of an entry with no job swaps it in the stand-alone list only', async () => {
        const jobEntry = buildJournalEntry({ title: 'Job' })
        const experience = buildWorkExperience({ entries: [jobEntry] })
        const held = buildJournalEntry({ workExperienceId: null, title: 'Before' })
        const written = { ...held, title: 'After' }
        api.updateJournalEntry.mockResolvedValue(written)
        api.getJournalEntryTypes.mockResolvedValue([])
        const journalStore = useJournalStore()
        journalStore.workExperiences = [experience]
        journalStore.standaloneEntries = [held]

        await expect(
            journalStore.updateJournalEntry({ ...newEntry(), id: written.id }),
        ).resolves.toEqual(written)

        expect(titles(journalStore.standaloneEntries)).toEqual(['After'])
        expect(titles(journalStore.workExperiences[0].entries)).toEqual(['Job'])
    })

    it('update that moves an entry onto a job drops it from the stand-alone list', async () => {
        const held = buildJournalEntry({ workExperienceId: null, title: 'Side project' })
        const experience = buildWorkExperience({ entries: [] })
        const written = { ...held, workExperienceId: experience.id }
        api.updateJournalEntry.mockResolvedValue(written)
        api.getWorkExperience.mockResolvedValue({ ...experience, entries: [written] })
        api.getJournalEntryTypes.mockResolvedValue([])
        const journalStore = useJournalStore()
        journalStore.workExperiences = [experience]
        journalStore.standaloneEntries = [held]

        await journalStore.updateJournalEntry({ ...newEntry(), id: held.id })

        expect(journalStore.standaloneEntries).toEqual([])
        expect(journalStore.workExperiences[0].entries).toEqual([written])
    })

    it('update leaves the entry alone when the api call fails', async () => {
        const entry = buildJournalEntry({ title: 'Before' })
        const experience = buildWorkExperience({ entries: [entry] })
        api.updateJournalEntry.mockRejectedValue(new Error('db down'))
        const journalStore = useJournalStore()
        journalStore.workExperiences = [experience]

        await expect(
            journalStore.updateJournalEntry({ ...newEntry(), id: entry.id }),
        ).rejects.toThrow('db down')

        expect(titles(journalStore.workExperiences[0].entries)).toEqual(['Before'])
        expect(api.getJournalEntryTypes).not.toHaveBeenCalled()
    })

    it('delete removes the entry from its experience only', async () => {
        const [keep, drop] = [buildJournalEntry({ title: 'Keep' }), buildJournalEntry()]
        const experience = buildWorkExperience({ entries: [keep, drop] })
        const bystander = buildWorkExperience({ entries: [buildJournalEntry({ title: 'Other' })] })
        api.getJournalEntryTypes.mockResolvedValue(['project'])
        const journalStore = useJournalStore()
        journalStore.workExperiences = [experience, bystander]

        await journalStore.deleteJournalEntry({ ...drop, workExperienceId: experience.id })

        expect(api.deleteJournalEntry).toHaveBeenCalledExactlyOnceWith(drop.id)
        expect(titles(journalStore.workExperiences[0].entries)).toEqual(['Keep'])
        expect(titles(journalStore.workExperiences[1].entries)).toEqual(['Other'])
        expect(journalStore.journalEntryTypes).toEqual(['project'])
    })

    it('delete of an entry with no job drops it from the stand-alone list only', async () => {
        const [keep, drop] = [
            buildJournalEntry({ workExperienceId: null, title: 'Keep' }),
            buildJournalEntry({ workExperienceId: null }),
        ]
        const experience = buildWorkExperience({ entries: [buildJournalEntry()] })
        api.getJournalEntryTypes.mockResolvedValue([])
        const journalStore = useJournalStore()
        journalStore.workExperiences = [experience]
        journalStore.standaloneEntries = [keep, drop]

        await journalStore.deleteJournalEntry(drop)

        expect(titles(journalStore.standaloneEntries)).toEqual(['Keep'])
        expect(experience.entries).toHaveLength(1)
        expect(api.getJournalEntryTypes).toHaveBeenCalledOnce()
    })

    it('restore of an entry with no job reloads the stand-alone list', async () => {
        const entry = buildJournalEntry({ workExperienceId: null })
        api.restoreJournalEntry.mockResolvedValue(true)
        api.getStandaloneJournalEntries.mockResolvedValue([entry])
        api.getJournalEntryTypes.mockResolvedValue([])
        const journalStore = useJournalStore()

        await expect(journalStore.restoreJournalEntry(entry)).resolves.toBe(true)

        expect(api.getWorkExperience).not.toHaveBeenCalled()
        expect(journalStore.standaloneEntries).toEqual([entry])
    })

    it('delete keeps the entry when the api call fails', async () => {
        const entry = buildJournalEntry()
        const experience = buildWorkExperience({ entries: [entry] })
        api.deleteJournalEntry.mockRejectedValue(new Error('db down'))
        const journalStore = useJournalStore()
        journalStore.workExperiences = [experience]

        await expect(
            journalStore.deleteJournalEntry({ ...entry, workExperienceId: experience.id }),
        ).rejects.toThrow('db down')

        expect(journalStore.workExperiences[0].entries).toEqual([entry])
    })

    // The push reloads the suggestions after any entry write, so a save asks only for a type they lack.
    it('a save under a type already suggested leaves the suggestions unread', async () => {
        const entry = buildJournalEntry({ type: 'kudos' })
        const experience = buildWorkExperience({ entries: [entry] })
        api.updateJournalEntry.mockResolvedValue({ ...entry, workExperienceId: experience.id })
        api.createJournalEntry.mockResolvedValue(entry.id)
        api.getWorkExperience.mockResolvedValue(experience)
        const journalStore = useJournalStore()
        journalStore.workExperiences = [experience]
        journalStore.journalEntryTypes = ['kudos', 'project']

        await journalStore.updateJournalEntry({ ...newEntry({ type: 'kudos' }), id: entry.id })
        await journalStore.createJournalEntry(
            newEntry({ workExperienceId: experience.id, type: 'project' }),
        )

        expect(api.getJournalEntryTypes).not.toHaveBeenCalled()
        expect(journalStore.journalEntryTypes).toEqual(['kudos', 'project'])
    })

    it("an edit to another known type reloads them, as it may have been the old type's last use", async () => {
        const entry = buildJournalEntry({ type: 'talk' })
        const experience = buildWorkExperience({ entries: [entry] })
        api.updateJournalEntry.mockResolvedValue({
            ...entry,
            workExperienceId: experience.id,
            type: 'project',
        })
        api.getJournalEntryTypes.mockResolvedValue(['project'])
        const journalStore = useJournalStore()
        journalStore.workExperiences = [experience]
        journalStore.journalEntryTypes = ['project', 'talk']

        await journalStore.updateJournalEntry({ ...newEntry({ type: 'project' }), id: entry.id })

        expect(journalStore.journalEntryTypes).toEqual(['project'])
    })

    it('a save under a new type reloads the suggestions', async () => {
        const entry = buildJournalEntry({ type: 'talk' })
        const experience = buildWorkExperience({ entries: [entry] })
        api.updateJournalEntry.mockResolvedValue({ ...entry, workExperienceId: experience.id })
        api.getJournalEntryTypes.mockResolvedValue(['project', 'talk'])
        const journalStore = useJournalStore()
        journalStore.workExperiences = [experience]
        journalStore.journalEntryTypes = ['project']

        await journalStore.updateJournalEntry({ ...newEntry({ type: 'talk' }), id: entry.id })

        expect(journalStore.journalEntryTypes).toEqual(['project', 'talk'])
    })

    it('loadJournalEntryTypes replaces the suggestions', async () => {
        api.getJournalEntryTypes.mockResolvedValue(['a', 'b'])
        const journalStore = useJournalStore()
        journalStore.journalEntryTypes = ['old']

        await journalStore.loadJournalEntryTypes()

        expect(journalStore.journalEntryTypes).toEqual(['a', 'b'])
    })
})

describe('contacts', () => {
    const newContact = (firstName = 'Jane') => ({
        firstName,
        lastName: null,
        email: null,
        phone: null,
        profileUrl: null,
        notes: null,
        jobTitle: null,
        companyId: null,
        preferredContactMethod: null,
        agreedToBeReference: false,
    })

    it('create reloads the list the way the api orders it', async () => {
        const [ann, zed] = [buildContact({ firstName: 'Ann' }), buildContact({ firstName: 'Zed' })]
        api.createContact.mockResolvedValue(ann.id)
        api.getAllContacts.mockResolvedValue([ann, zed])
        const journalStore = useJournalStore()
        journalStore.contacts = [zed]

        const id = await journalStore.createContact(newContact('Ann'))

        expect(id).toBe(ann.id)
        expect(journalStore.contacts.map((c) => c.firstName)).toEqual(['Ann', 'Zed'])
    })

    it('create keeps the list when the api call fails', async () => {
        const held = buildContact()
        api.createContact.mockRejectedValue(new Error('db down'))
        const journalStore = useJournalStore()
        journalStore.contacts = [held]

        await expect(journalStore.createContact(newContact())).rejects.toThrow('db down')

        expect(journalStore.contacts).toEqual([held])
        expect(api.getAllContacts).not.toHaveBeenCalled()
    })

    it('update swaps the contact into the list and into every reference holding it', async () => {
        const contact = buildContact({ firstName: 'Old' })
        const bystander = buildContact({ firstName: 'Other' })
        const experience = buildWorkExperience({
            references: [
                buildWorkExperienceReference({ contact }),
                buildWorkExperienceReference({ contact: bystander }),
            ],
        })
        const written = { ...contact, firstName: 'New' }
        api.updateContact.mockResolvedValue(written)
        const journalStore = useJournalStore()
        journalStore.contacts = [bystander, contact]
        journalStore.workExperiences = [experience]

        await journalStore.updateContact({ ...newContact('New'), id: contact.id })

        expect(journalStore.contacts.map((c) => c.firstName)).toEqual(['Other', 'New'])
        expect(journalStore.workExperiences[0].references.map((r) => r.contact.firstName)).toEqual([
            'New',
            'Other',
        ])
    })

    it('update leaves the contact alone when the api call fails', async () => {
        const contact = buildContact({ firstName: 'Old' })
        api.updateContact.mockRejectedValue(new Error('db down'))
        const journalStore = useJournalStore()
        journalStore.contacts = [contact]

        await expect(
            journalStore.updateContact({ ...newContact('New'), id: contact.id }),
        ).rejects.toThrow('db down')

        expect(journalStore.contacts[0].firstName).toBe('Old')
    })

    it('replaceContact does not add a contact it does not hold', () => {
        const held = buildContact()
        const journalStore = useJournalStore()
        journalStore.contacts = [held]

        journalStore.replaceContact(buildContact())

        expect(journalStore.contacts).toEqual([held])
    })

    it('delete removes the contact and every reference link to it', async () => {
        const gone = buildContact()
        const kept = buildContact()
        const first = buildWorkExperience({
            references: [
                buildWorkExperienceReference({ contact: gone }),
                buildWorkExperienceReference({ contact: kept }),
            ],
        })
        const second = buildWorkExperience({
            references: [buildWorkExperienceReference({ contact: gone })],
        })
        const journalStore = useJournalStore()
        journalStore.contacts = [gone, kept]
        journalStore.workExperiences = [first, second]

        await journalStore.deleteContact(gone.id)

        expect(api.deleteContact).toHaveBeenCalledExactlyOnceWith(gone.id)
        expect(journalStore.contacts).toEqual([kept])
        expect(journalStore.workExperiences[0].references.map((r) => r.contact.id)).toEqual([
            kept.id,
        ])
        expect(journalStore.workExperiences[1].references).toEqual([])
    })

    it("delete drops the contact's links from every application, and no one else's", async () => {
        const gone = buildContact()
        const kept = buildContact()
        const trackerId = crypto.randomUUID()
        const tracker = buildApplicationTracker({
            id: trackerId,
            contacts: [
                buildApplicationContact({ applicationTrackerId: trackerId, contactId: gone.id }),
                buildApplicationContact({ applicationTrackerId: trackerId, contactId: kept.id }),
            ],
        })
        seedApplicationTrackers([tracker])
        const journalStore = useJournalStore()
        journalStore.contacts = [gone, kept]

        await journalStore.deleteContact(gone.id)

        const [held] = useApplicationStore().applicationTrackers
        expect(held.contacts.map((l) => l.contactId)).toEqual([kept.id])
    })

    it('delete keeps the contact and its links when the api call fails', async () => {
        const contact = buildContact()
        const experience = buildWorkExperience({
            references: [buildWorkExperienceReference({ contact })],
        })
        api.deleteContact.mockRejectedValue(new Error('db down'))
        const journalStore = useJournalStore()
        journalStore.contacts = [contact]
        journalStore.workExperiences = [experience]

        await expect(journalStore.deleteContact(contact.id)).rejects.toThrow('db down')

        expect(journalStore.contacts).toEqual([contact])
        expect(journalStore.workExperiences[0].references).toHaveLength(1)
    })

    it('pickContactPhoto swaps in the picked row and returns it', async () => {
        const contact = buildContact()
        const picked = { ...contact, photoFileName: 'p.png' }
        api.pickContactPhoto.mockResolvedValue(picked)
        const journalStore = useJournalStore()
        journalStore.contacts = [contact]

        await expect(journalStore.pickContactPhoto(contact.id)).resolves.toEqual(picked)

        expect(api.pickContactPhoto).toHaveBeenCalledExactlyOnceWith(contact.id)
        expect(journalStore.contacts[0].photoFileName).toBe('p.png')
    })

    it('pickContactPhoto changes nothing when the user cancels the dialog', async () => {
        const contact = buildContact()
        api.pickContactPhoto.mockResolvedValue(null)
        const journalStore = useJournalStore()
        journalStore.contacts = [contact]

        await expect(journalStore.pickContactPhoto(contact.id)).resolves.toBeNull()

        expect(journalStore.contacts).toEqual([contact])
    })

    it('clearContactPhoto swaps in the cleared row', async () => {
        const contact = buildContact({ photoFileName: 'p.png' })
        api.clearContactPhoto.mockResolvedValue({ ...contact, photoFileName: null })
        const journalStore = useJournalStore()
        journalStore.contacts = [contact]

        await journalStore.clearContactPhoto(contact.id)

        expect(api.clearContactPhoto).toHaveBeenCalledExactlyOnceWith(contact.id)
        expect(journalStore.contacts[0].photoFileName).toBeNull()
    })

    it('a contact photo change reaches the references holding the contact', async () => {
        const contact = buildContact()
        const experience = buildWorkExperience({
            references: [buildWorkExperienceReference({ contact })],
        })
        api.pickContactPhoto.mockResolvedValue({ ...contact, photoFileName: 'p.png' })
        const journalStore = useJournalStore()
        journalStore.contacts = [contact]
        journalStore.workExperiences = [experience]

        await journalStore.pickContactPhoto(contact.id)

        expect(journalStore.workExperiences[0].references[0].contact.photoFileName).toBe('p.png')
    })
})

describe('work experience references', () => {
    it('add links the contact and re-reads the experience', async () => {
        const experience = buildWorkExperience()
        const reference = buildWorkExperienceReference({ workExperienceId: experience.id })
        api.createWorkExperienceReference.mockResolvedValue(reference.id)
        api.getWorkExperience.mockResolvedValue({ ...experience, references: [reference] })
        const journalStore = useJournalStore()
        journalStore.workExperiences = [experience]
        const input = {
            workExperienceId: experience.id,
            contactId: reference.contact.id,
            relationship: 'Manager',
        }

        const id = await journalStore.addWorkExperienceReference(input)

        expect(id).toBe(reference.id)
        expect(api.createWorkExperienceReference).toHaveBeenCalledExactlyOnceWith(input)
        expect(journalStore.workExperiences[0].references).toEqual([reference])
    })

    it('add leaves the experience alone when the api call fails', async () => {
        const experience = buildWorkExperience()
        api.createWorkExperienceReference.mockRejectedValue(new Error('db down'))
        const journalStore = useJournalStore()
        journalStore.workExperiences = [experience]

        await expect(
            journalStore.addWorkExperienceReference({
                workExperienceId: experience.id,
                contactId: 'c',
                relationship: null,
            }),
        ).rejects.toThrow('db down')

        expect(api.getWorkExperience).not.toHaveBeenCalled()
        expect(journalStore.workExperiences[0].references).toEqual([])
    })

    it('update swaps the reference in place within its experience', async () => {
        const [a, b] = [
            buildWorkExperienceReference({ relationship: 'Peer' }),
            buildWorkExperienceReference({ relationship: 'Boss' }),
        ]
        const experience = buildWorkExperience({ references: [a, b] })
        const written = { ...a, workExperienceId: experience.id, relationship: 'Mentor' }
        api.updateWorkExperienceReference.mockResolvedValue(written)
        const journalStore = useJournalStore()
        journalStore.workExperiences = [experience]

        await expect(
            journalStore.updateWorkExperienceReference({ id: a.id, relationship: 'Mentor' }),
        ).resolves.toEqual(written)

        expect(journalStore.workExperiences[0].references.map((r) => r.relationship)).toEqual([
            'Mentor',
            'Boss',
        ])
    })

    it('update leaves the reference alone when the api call fails', async () => {
        const reference = buildWorkExperienceReference({ relationship: 'Peer' })
        const experience = buildWorkExperience({ references: [reference] })
        api.updateWorkExperienceReference.mockRejectedValue(new Error('db down'))
        const journalStore = useJournalStore()
        journalStore.workExperiences = [experience]

        await expect(
            journalStore.updateWorkExperienceReference({ id: reference.id, relationship: 'Boss' }),
        ).rejects.toThrow('db down')

        expect(journalStore.workExperiences[0].references[0].relationship).toBe('Peer')
    })

    it('remove drops the link but keeps the contact', async () => {
        const contact = buildContact()
        const [drop, keep] = [
            buildWorkExperienceReference({ contact }),
            buildWorkExperienceReference(),
        ]
        const experience = buildWorkExperience({ references: [drop, keep] })
        const journalStore = useJournalStore()
        journalStore.contacts = [contact]
        journalStore.workExperiences = [experience]

        await journalStore.removeWorkExperienceReference(experience.id, drop.id)

        expect(api.deleteWorkExperienceReference).toHaveBeenCalledExactlyOnceWith(drop.id)
        expect(journalStore.workExperiences[0].references).toEqual([keep])
        expect(journalStore.contacts).toEqual([contact])
    })

    it('remove keeps the link when the api call fails', async () => {
        const reference = buildWorkExperienceReference()
        const experience = buildWorkExperience({ references: [reference] })
        api.deleteWorkExperienceReference.mockRejectedValue(new Error('db down'))
        const journalStore = useJournalStore()
        journalStore.workExperiences = [experience]

        await expect(
            journalStore.removeWorkExperienceReference(experience.id, reference.id),
        ).rejects.toThrow('db down')

        expect(journalStore.workExperiences[0].references).toEqual([reference])
    })
})

describe('education and certifications', () => {
    it('create reloads the list', async () => {
        const created = buildEducation({ school: 'New' })
        api.createEducation.mockResolvedValue(created.id)
        api.getAllEducation.mockResolvedValue([created])
        const journalStore = useJournalStore()

        const {
            id: _,
            objectCreated: __,
            objectUpdated: ___,
            objectDeleted: ____,
            ...input
        } = created
        expect(await journalStore.createEducation(input)).toBe(created.id)
        expect(api.createEducation).toHaveBeenCalledExactlyOnceWith(input, undefined)
        expect(journalStore.education).toEqual([created])
    })

    it('update swaps the written row in place', async () => {
        const [a, b] = [buildCertification({ name: 'A' }), buildCertification({ name: 'B' })]
        api.updateCertification.mockResolvedValue({ ...a, name: 'A2' })
        const journalStore = useJournalStore()
        journalStore.certifications = [a, b]

        await journalStore.updateCertification({ ...a, name: 'A2' })

        expect(journalStore.certifications.map((c) => c.name)).toEqual(['A2', 'B'])
    })

    it('delete removes only that row', async () => {
        const [a, b] = [buildEducation(), buildEducation()]
        api.deleteEducation.mockResolvedValue(true)
        const journalStore = useJournalStore()
        journalStore.education = [a, b]

        await journalStore.deleteEducation(a.id)

        expect(api.deleteEducation).toHaveBeenCalledExactlyOnceWith(a.id)
        expect(journalStore.education).toEqual([b])
    })

    it('certification create reloads the list and returns the id', async () => {
        const created = buildCertification({ name: 'New' })
        api.createCertification.mockResolvedValue(created.id)
        api.getAllCertifications.mockResolvedValue([created])
        const journalStore = useJournalStore()

        const {
            id: _,
            objectCreated: __,
            objectUpdated: ___,
            objectDeleted: ____,
            ...input
        } = created
        expect(await journalStore.createCertification(input)).toBe(created.id)
        expect(api.createCertification).toHaveBeenCalledExactlyOnceWith(input, undefined)
        expect(journalStore.certifications).toEqual([created])
    })

    it('education update swaps the written row in place and returns it', async () => {
        const [a, b] = [buildEducation({ school: 'A' }), buildEducation({ school: 'B' })]
        const written = { ...b, school: 'B2' }
        api.updateEducation.mockResolvedValue(written)
        const journalStore = useJournalStore()
        journalStore.education = [a, b]

        expect(await journalStore.updateEducation(written)).toEqual(written)

        expect(api.updateEducation).toHaveBeenCalledExactlyOnceWith(written)
        expect(journalStore.education.map((e) => e.school)).toEqual(['A', 'B2'])
    })

    it('update does not add a row it does not hold', async () => {
        const held = [buildEducation()]
        const heldCert = [buildCertification()]
        api.updateEducation.mockResolvedValue(buildEducation())
        api.updateCertification.mockResolvedValue(buildCertification())
        const journalStore = useJournalStore()
        journalStore.education = [...held]
        journalStore.certifications = [...heldCert]

        await journalStore.updateEducation(buildEducation())
        await journalStore.updateCertification(buildCertification())

        expect(journalStore.education).toEqual(held)
        expect(journalStore.certifications).toEqual(heldCert)
    })

    it('certification delete removes only that row', async () => {
        const [a, b] = [buildCertification(), buildCertification()]
        api.deleteCertification.mockResolvedValue(true)
        const journalStore = useJournalStore()
        journalStore.certifications = [a, b]

        expect(await journalStore.deleteCertification(b.id)).toBe(true)

        expect(api.deleteCertification).toHaveBeenCalledExactlyOnceWith(b.id)
        expect(journalStore.certifications).toEqual([a])
    })
})

describe('skills', () => {
    it('clearing years keeps the skill and writes null', async () => {
        const skill = buildSkill({ name: 'Go', yearsOfExperience: 4 })
        api.getAllSkills.mockResolvedValue([{ ...skill, yearsOfExperience: null }])
        const journalStore = useJournalStore()
        journalStore.skills = [skill]

        await journalStore.setSkillYears('go', null)

        expect(api.deleteSkill).not.toHaveBeenCalled()
        expect(api.updateSkill).toHaveBeenCalledExactlyOnceWith({
            id: skill.id,
            name: 'Go',
            yearsOfExperience: null,
            note: null,
        })
        expect(journalStore.skills[0]?.yearsOfExperience).toBeNull()
    })

    it('setting years keeps the note, and setting a note keeps the years', async () => {
        const skill = buildSkill({ name: 'Go', yearsOfExperience: 4, note: 'Backend' })
        api.getAllSkills.mockResolvedValue([skill])
        const journalStore = useJournalStore()
        journalStore.skills = [skill]

        await journalStore.setSkillYears('Go', 5)
        await journalStore.setSkillNote('go', '  Services and CLIs ')

        expect(api.updateSkill.mock.calls).toEqual([
            [{ id: skill.id, name: 'Go', yearsOfExperience: 5, note: 'Backend' }],
            [{ id: skill.id, name: 'Go', yearsOfExperience: 4, note: 'Services and CLIs' }],
        ])
    })

    it('a note on a tag with no skill row creates one; a blank note on it writes nothing', async () => {
        api.getAllSkills.mockResolvedValue([])
        const journalStore = useJournalStore()

        await journalStore.setSkillNote('Kubernetes', '   ')
        expect(api.createSkill).not.toHaveBeenCalled()

        await journalStore.setSkillNote('Kubernetes', 'Ran our clusters')
        expect(api.createSkill).toHaveBeenCalledExactlyOnceWith({
            name: 'Kubernetes',
            yearsOfExperience: null,
            note: 'Ran our clusters',
        })
    })

    it('clearing the last value on a tagged skill deletes its row', async () => {
        const skill = buildSkill({ name: 'Go', yearsOfExperience: 4 })
        api.getAllSkills.mockResolvedValue([])
        const journalStore = useJournalStore()
        journalStore.workExperiences = [buildWorkExperience({ tags: ['go'] })]
        journalStore.skills = [skill]

        await journalStore.setSkillYears('Go', null)

        expect(api.updateSkill).not.toHaveBeenCalled()
        expect(api.deleteSkill).toHaveBeenCalledExactlyOnceWith(skill.id)
    })

    it('clearing years on a tag with no skill row writes nothing', async () => {
        const journalStore = useJournalStore()

        await journalStore.setSkillYears('Go', null)

        expect(api.createSkill).not.toHaveBeenCalled()
        expect(api.updateSkill).not.toHaveBeenCalled()
    })

    it('lists skill rows and every kind of tag once, by name, with where each is used', () => {
        const journalStore = useJournalStore()
        const entry = buildJournalEntry({ title: 'Payments rewrite', tags: ['go'] })
        journalStore.workExperiences = [
            buildWorkExperience({
                title: 'Staff Engineer',
                tags: ['Go', 'Kubernetes'],
                entries: [entry],
            }),
        ]
        journalStore.standaloneEntries = [
            buildJournalEntry({ workExperienceId: null, title: 'Feed reader', tags: ['Rust'] }),
        ]
        journalStore.education = [buildEducation({ school: 'CU Boulder', tags: ['Java'] })]
        journalStore.certifications = [buildCertification({ name: 'CKA', tags: ['kubernetes'] })]
        journalStore.skills = [
            buildSkill({ name: 'GO', yearsOfExperience: 4 }),
            buildSkill({ name: 'Rust' }),
        ]

        const listed = journalStore.journalSkills.map((s) => [s.name, s.uses.map((u) => u.title)])

        expect(listed).toEqual([
            ['GO', ['Staff Engineer', 'Payments rewrite']],
            ['Java', ['CU Boulder']],
            ['Kubernetes', ['Staff Engineer', 'CKA']],
            ['Rust', ['Feed reader']],
        ])
        expect([...journalStore.journalSkillKeys]).toEqual(['go', 'java', 'kubernetes', 'rust'])
    })
})

// Each lookup below puts its target second, so one that takes the first row fails.
describe('changes that find their experience in the list', () => {
    function twoExperiences(patch: Parameters<typeof buildWorkExperience>[0] = {}) {
        const journalStore = useJournalStore()
        const other = buildWorkExperience({ title: 'Other' })
        const target = buildWorkExperience({ title: 'Target', ...patch })
        journalStore.workExperiences = [other, target]
        api.getJournalEntryTypes.mockResolvedValue([])
        return { journalStore, target }
    }

    it('an entry update lands in its own experience', async () => {
        const [a, b] = [buildJournalEntry({ title: 'A' }), buildJournalEntry({ title: 'B' })]
        const { journalStore, target } = twoExperiences({ entries: [a, b] })
        api.updateJournalEntry.mockResolvedValue({
            ...b,
            workExperienceId: target.id,
            title: 'B!',
        })

        await journalStore.updateJournalEntry({ ...newEntry(), id: b.id })

        expect(titles(journalStore.workExperiences[1].entries)).toEqual(['A', 'B!'])
        expect(journalStore.workExperiences[0].entries).toEqual([])
    })

    it('an entry update its experience does not hold re-reads only that experience', async () => {
        const held = buildJournalEntry({ title: 'Held' })
        const { journalStore, target } = twoExperiences({ entries: [held] })
        const stranger = buildJournalEntry({ workExperienceId: target.id, title: 'Stranger' })
        api.updateJournalEntry.mockResolvedValue(stranger)
        api.getWorkExperience.mockResolvedValue({ ...target, entries: [held, stranger] })

        await journalStore.updateJournalEntry({ ...newEntry(), id: stranger.id })

        expect(api.getWorkExperience.mock.calls).toEqual([[target.id]])
        expect(titles(journalStore.workExperiences[1].entries)).toEqual(['Held', 'Stranger'])
    })

    it('an entry delete removes it from its own experience', async () => {
        const entry = buildJournalEntry()
        const { journalStore, target } = twoExperiences({ entries: [entry] })
        api.deleteJournalEntry.mockResolvedValue(true)

        await journalStore.deleteJournalEntry({ id: entry.id, workExperienceId: target.id })

        expect(journalStore.workExperiences[1].entries).toEqual([])
    })

    it('a reference update lands in its own experience, at its own row', async () => {
        const [a, b] = [
            buildWorkExperienceReference({ relationship: 'Peer' }),
            buildWorkExperienceReference({ relationship: 'Boss' }),
        ]
        const { journalStore, target } = twoExperiences({ references: [a, b] })
        api.updateWorkExperienceReference.mockResolvedValue({
            ...b,
            workExperienceId: target.id,
            relationship: 'Mentor',
        })

        await journalStore.updateWorkExperienceReference({ id: b.id, relationship: 'Mentor' })

        expect(journalStore.workExperiences[1].references.map((r) => r.relationship)).toEqual([
            'Peer',
            'Mentor',
        ])
        expect(journalStore.workExperiences[0].references).toEqual([])
    })

    it('a reference update its experience does not hold adds nothing', async () => {
        const held = buildWorkExperienceReference()
        const { journalStore, target } = twoExperiences({ references: [held] })
        api.updateWorkExperienceReference.mockResolvedValue(
            buildWorkExperienceReference({ workExperienceId: target.id }),
        )

        await journalStore.updateWorkExperienceReference({ id: 'x', relationship: null })

        expect(Object.keys(journalStore.workExperiences[1].references)).toEqual(['0'])
        expect(journalStore.workExperiences[1].references).toEqual([held])
    })

    it('a reference update for an experience it does not hold returns the row', async () => {
        const { journalStore } = twoExperiences()
        const written = buildWorkExperienceReference({ workExperienceId: 'missing' })
        api.updateWorkExperienceReference.mockResolvedValue(written)

        await expect(
            journalStore.updateWorkExperienceReference({ id: written.id, relationship: null }),
        ).resolves.toEqual(written)
    })

    it('removing a reference edits only its own experience', async () => {
        const ref = buildWorkExperienceReference()
        const { journalStore, target } = twoExperiences({ references: [ref] })
        api.deleteWorkExperienceReference.mockResolvedValue(true)

        await journalStore.removeWorkExperienceReference(target.id, ref.id)

        expect(journalStore.workExperiences[1].references).toEqual([])
    })

    it('removing a reference of an experience it does not hold still deletes it', async () => {
        const { journalStore } = twoExperiences()
        api.deleteWorkExperienceReference.mockResolvedValue(true)

        await expect(journalStore.removeWorkExperienceReference('missing', 'r')).resolves.toBe(true)
    })
})

describe('skill rows', () => {
    beforeEach(() => {
        api.getAllSkills.mockResolvedValue([])
    })

    it('finds the row by key, not by position', async () => {
        const rust = buildSkill({ name: 'Rust', yearsOfExperience: 1 })
        const go = buildSkill({ name: 'Go', yearsOfExperience: 4 })
        const journalStore = useJournalStore()
        journalStore.skills = [rust, go]

        await journalStore.setSkillYears('GO', 5)

        expect(api.updateSkill).toHaveBeenCalledExactlyOnceWith({
            id: go.id,
            name: 'Go',
            yearsOfExperience: 5,
            note: null,
        })
    })

    it('keeps a tagged row that still has years or a note', async () => {
        const journalStore = useJournalStore()
        journalStore.workExperiences = [buildWorkExperience({ tags: ['Go', 'Rust'] })]
        const go = buildSkill({ name: 'Go', yearsOfExperience: 4, note: 'Backend' })
        const rust = buildSkill({ name: 'Rust', yearsOfExperience: 2, note: 'CLIs' })
        journalStore.skills = [go, rust]
        api.getAllSkills.mockResolvedValue([go, rust])

        await journalStore.setSkillNote('Go', null)
        await journalStore.setSkillYears('Rust', null)

        expect(api.deleteSkill).not.toHaveBeenCalled()
        expect(api.updateSkill.mock.calls).toEqual([
            [{ id: go.id, name: 'Go', yearsOfExperience: 4, note: null }],
            [{ id: rust.id, name: 'Rust', yearsOfExperience: null, note: 'CLIs' }],
        ])
    })

    it('keeps an emptied row when only a different skill is tagged', async () => {
        const journalStore = useJournalStore()
        journalStore.workExperiences = [buildWorkExperience({ tags: ['Go'] })]
        const rust = buildSkill({ name: 'Rust', yearsOfExperience: 2 })
        journalStore.skills = [rust]

        await journalStore.setSkillYears('Rust', null)

        expect(api.deleteSkill).not.toHaveBeenCalled()
        expect(api.updateSkill).toHaveBeenCalledOnce()
    })

    it('makes a row only from values that are set, with a trimmed name', async () => {
        const journalStore = useJournalStore()

        await journalStore.patchSkill('Go', { note: undefined })
        expect(api.createSkill).not.toHaveBeenCalled()

        await journalStore.patchSkill('  Go ', { yearsOfExperience: 3, note: null })
        expect(api.createSkill).toHaveBeenCalledExactlyOnceWith({
            name: 'Go',
            yearsOfExperience: 3,
            note: null,
        })
    })

    it('clearing a note with null writes null', async () => {
        const go = buildSkill({ name: 'Go', yearsOfExperience: 4, note: 'Backend' })
        const journalStore = useJournalStore()
        journalStore.skills = [go]

        await journalStore.setSkillNote('Go', null)

        expect(api.updateSkill).toHaveBeenCalledExactlyOnceWith({
            id: go.id,
            name: 'Go',
            yearsOfExperience: 4,
            note: null,
        })
    })

    it('delete drops only that row', async () => {
        const [a, b] = [buildSkill({ name: 'Go' }), buildSkill({ name: 'Rust' })]
        api.deleteSkill.mockResolvedValue(true)
        const journalStore = useJournalStore()
        journalStore.skills = [a, b]

        await journalStore.deleteSkill(a.id)

        expect(journalStore.skills).toEqual([b])
    })

    it('skillYears reads years by key from the skill rows', () => {
        const journalStore = useJournalStore()
        journalStore.skills = [buildSkill({ name: 'Go', yearsOfExperience: 4 })]

        expect(journalStore.skillYears.get('go')).toBe(4)
    })
})

// A create or an undone delete re-reads its whole list; the rows it didn't touch must stay
// the objects the page already shows, as they do when the push re-reads the same list.
describe('a list re-read after a create or a restore', () => {
    const LISTS = [
        ['skills', 'getAllSkills', 'restoreSkill', buildSkill],
        ['education', 'getAllEducation', 'restoreEducation', buildEducation],
        ['certifications', 'getAllCertifications', 'restoreCertification', buildCertification],
        ['awards', 'getAllAwards', 'restoreAward', buildAward],
        ['contacts', 'getAllContacts', 'restoreContact', buildContact],
    ] as const

    it.each(LISTS)(
        '%s: a restore keeps the rows already held',
        async (list, read, restore, build) => {
            const [kept, back] = [build(), build()]
            const journalStore = useJournalStore()
            journalStore.$patch({ [list]: [kept] })
            const held = journalStore[list][0]
            api[restore].mockResolvedValue(true)
            api[read].mockResolvedValue(structuredClone([kept, back]) as never)

            await expect(journalStore[restore](back.id)).resolves.toBe(true)

            expect(journalStore[list].map((row) => row.id)).toEqual([kept.id, back.id])
            expect(journalStore[list][0]).toBe(held)
        },
    )

    it('a created skill, and years set on one, keep the other skills', async () => {
        const [kept, made] = [buildSkill({ name: 'Go' }), buildSkill({ name: 'Rust' })]
        const journalStore = useJournalStore()
        journalStore.skills = [kept]
        const held = journalStore.skills[0]
        api.createSkill.mockResolvedValue(made.id)
        api.getAllSkills.mockResolvedValue(structuredClone([kept, made]))

        await journalStore.createSkill({ name: 'Rust', yearsOfExperience: null, note: null })
        expect(journalStore.skills[0]).toBe(held)

        api.getAllSkills.mockResolvedValue(
            structuredClone([kept, { ...made, yearsOfExperience: 3 }]),
        )
        await journalStore.setSkillYears('Rust', 3)

        expect(journalStore.skills[0]).toBe(held)
        expect(journalStore.skills[1].yearsOfExperience).toBe(3)
    })

    it.each([
        ['education', 'getAllEducation', 'createEducation', buildEducation],
        ['certifications', 'getAllCertifications', 'createCertification', buildCertification],
        ['awards', 'getAllAwards', 'createAward', buildAward],
        ['contacts', 'getAllContacts', 'createContact', buildContact],
    ] as const)('%s: a create keeps the rows already held', async (list, read, create, build) => {
        const [kept, made] = [build(), build()]
        const journalStore = useJournalStore()
        journalStore.$patch({ [list]: [kept] })
        const held = journalStore[list][0]
        api[create].mockResolvedValue(made.id)
        api[read].mockResolvedValue(structuredClone([kept, made]) as never)

        // The input's fields don't matter here: the fake api answers whatever it is given.
        await journalStore[create](made as never)

        expect(journalStore[list].map((row) => row.id)).toEqual([kept.id, made.id])
        expect(journalStore[list][0]).toBe(held)
    })
})

describe('restoreContact', () => {
    it('with no jobs or applications given, reloads only the contacts', async () => {
        const contact = buildContact()
        api.restoreContact.mockResolvedValue(true)
        api.getAllContacts.mockResolvedValue([contact])
        const journalStore = useJournalStore()

        await expect(journalStore.restoreContact(contact.id)).resolves.toBe(true)

        expect(journalStore.contacts).toEqual([contact])
        expect(api.getWorkExperience).not.toHaveBeenCalled()
        expect(api.getApplicationTracker).not.toHaveBeenCalled()
    })
})
