// The journal: work experiences with their entries and references, contacts,
// skills, education, certifications and awards.
import { defineStore } from 'pinia'
import type {
    Award,
    AwardUpdate,
    Certification,
    CertificationUpdate,
    Contact,
    ContactUpdate,
    Education,
    EducationUpdate,
    JournalEntry,
    JournalEntryUpdate,
    NewAward,
    NewCertification,
    NewContact,
    NewEducation,
    NewJournalEntry,
    NewSkill,
    NewWorkExperience,
    NewWorkExperienceReference,
    NewWorkExperienceWithEntries,
    Skill,
    WorkExperience,
    WorkExperienceReferenceUpdate,
    WorkExperienceSave,
    WorkExperienceUpdate,
    EntryChanges,
    EntryChangesSaved,
} from '../models'
import { journalSkills, skillKey, skillYearsByKey, type JournalSkill } from '../shared/skills'
import type { DataChanges } from '../shared/dataChanges'
import { recordUndo, undoBatch, type RecordUndo, type UndoEntry } from '../composables/undo'
import { useApplicationStore } from './applications'
import { MAX_SINGLE_READS, placeRow, reconcile } from './reconcile'
import { recordCreate, recordDelete } from './undoable'

/** What a journal entry's delete and restore need. */
type JournalEntryRef = Pick<JournalEntry, 'id' | 'workExperienceId'>

export async function fetchJournal() {
    const [
        workExperiences,
        standaloneEntries,
        contacts,
        journalEntryTypes,
        skills,
        education,
        certifications,
        awards,
    ] = await Promise.all([
        window.api.getAllWorkExperiences(),
        window.api.getStandaloneJournalEntries(),
        window.api.getAllContacts(),
        window.api.getJournalEntryTypes(),
        window.api.getAllSkills(),
        window.api.getAllEducation(),
        window.api.getAllCertifications(),
        window.api.getAllAwards(),
    ])
    return {
        workExperiences,
        standaloneEntries,
        contacts,
        journalEntryTypes,
        skills,
        education,
        certifications,
        awards,
    }
}

export const useJournalStore = defineStore('journal', {
    state: () => ({
        workExperiences: [] as WorkExperience[],
        /** Entries that belong to no job: side projects, volunteering, mentoring. */
        standaloneEntries: [] as JournalEntry[],
        contacts: [] as Contact[],
        /** Every entry type the user has saved, for the type field's suggestions. */
        journalEntryTypes: [] as string[],
        /** The user's years per skill. Journal tags and listing skills read them by name. */
        skills: [] as Skill[],
        education: [] as Education[],
        certifications: [] as Certification[],
        awards: [] as Award[],
        /** Keys of the collapsed journal sections and company cards
         *  (`section:<id>`, `group:<id>`). Lasts the session, so leaving the
         *  page and coming back keeps the layout. */
        journalCollapsed: new Set<string>(),
    }),
    getters: {
        /** The user's years with each skill, by `skillKey`. */
        skillYears(state): Map<string, number> {
            return skillYearsByKey(state.skills)
        },

        /** Every skill row and journal tag, for the Skills section. */
        journalSkills(state): JournalSkill[] {
            return journalSkills(state)
        },

        /** Every skill the journal names, by `skillKey`: what a listing's skills match against. */
        journalSkillKeys(): Set<string> {
            return new Set(this.journalSkills.map((s) => skillKey(s.name)))
        },
    },
    actions: {
        async loadJournal() {
            this.$patch(await fetchJournal())
        },

        setJournalCollapsed(key: string, collapsed: boolean) {
            if (collapsed) this.journalCollapsed.add(key)
            else this.journalCollapsed.delete(key)
        },

        /** Re-reads what a push names: the rows written, and the jobs and contacts
         *  showing a changed company or contact. The small lists reload whole. */
        async applyChanges(changes: DataChanges) {
            const companies = new Set(changes.company)
            const contactIds = new Set(changes.contact)
            for (const c of this.contacts)
                if (c.company && companies.has(c.company.id)) contactIds.add(c.id)
            const experienceIds = new Set(changes.workExperience)
            for (const e of this.workExperiences) {
                const shows = e.references.some(
                    (r) =>
                        contactIds.has(r.contact.id) ||
                        (r.contact.company && companies.has(r.contact.company.id)),
                )
                if (shows || (e.company && companies.has(e.company.id))) experienceIds.add(e.id)
            }
            const loads: Promise<unknown>[] =
                experienceIds.size > MAX_SINGLE_READS
                    ? [this.loadWorkExperiences()]
                    : [...experienceIds].map((id) => this.refreshWorkExperience(id))
            if (contactIds.size > MAX_SINGLE_READS) loads.push(this.loadContacts())
            else
                loads.push(
                    ...[...contactIds].map(async (id) => {
                        const contact = await window.api.getContact(id)
                        // With it, so no link is left on screen naming nobody before the parts' own re-read lands.
                        if (!contact) useApplicationStore().dropContactLinks(id)
                        placeRow(this.contacts, id, contact)
                    }),
                )
            if (changes.workExperience?.length || changes.journalEntry?.length)
                loads.push(this.loadJournalEntryTypes())
            if (changes.journalEntry?.length) loads.push(this.loadStandaloneEntries())
            if (changes.skill?.length)
                loads.push(
                    window.api.getAllSkills().then((s) => {
                        this.skills = reconcile(this.skills, s)
                    }),
                )
            if (changes.education?.length)
                loads.push(
                    window.api.getAllEducation().then((e) => {
                        this.education = reconcile(this.education, e)
                    }),
                )
            if (changes.certification?.length)
                loads.push(
                    window.api.getAllCertifications().then((c) => {
                        this.certifications = reconcile(this.certifications, c)
                    }),
                )
            if (changes.award?.length)
                loads.push(
                    window.api.getAllAwards().then((a) => {
                        this.awards = reconcile(this.awards, a)
                    }),
                )
            await Promise.all(loads)
        },

        /** Years for a skill by name, shared by every tag with that name. Null
         *  forgets the years but keeps the skill. */
        async setSkillYears(name: string, years: number | null) {
            await this.patchSkill(name, { yearsOfExperience: years })
        },

        /** The user's own note on a skill, by name. Null clears it but keeps the skill. */
        async setSkillNote(name: string, note: string | null) {
            await this.patchSkill(name, { note: note?.trim() || null })
        },

        /** Writes onto the row with this name, or makes one when there is something to keep.
         *  A row left empty goes when a tag still lists the skill, so it leaves with its tags. */
        async patchSkill(name: string, patch: Partial<Pick<Skill, 'yearsOfExperience' | 'note'>>) {
            const key = skillKey(name)
            const existing = this.skills.find((s) => skillKey(s.name) === key)
            if (existing) {
                const next = {
                    id: existing.id,
                    name: existing.name,
                    yearsOfExperience: existing.yearsOfExperience,
                    note: existing.note,
                    ...patch,
                }
                const tagged = !!this.journalSkills.find((s) => skillKey(s.name) === key)?.uses
                    .length
                if (tagged && next.yearsOfExperience === null && next.note === null) {
                    await window.api.deleteSkill(existing.id)
                } else {
                    await window.api.updateSkill(next)
                }
            } else if (Object.values(patch).some((v) => v !== null && v !== undefined)) {
                await window.api.createSkill({
                    name: name.trim(),
                    yearsOfExperience: null,
                    note: null,
                    ...patch,
                })
            }
            this.skills = reconcile(this.skills, await window.api.getAllSkills())
        },

        /** A skill from the Skills section, not tied to any tag. */
        async createSkill(input: NewSkill, record = recordUndo, imported?: true) {
            const id = await window.api.createSkill(input, imported)
            this.skills = reconcile(this.skills, await window.api.getAllSkills())
            recordCreate(
                record,
                (r) => this.deleteSkill(id, r),
                () => this.restoreSkill(id),
            )
            return id
        },

        async deleteSkill(id: string, record = recordUndo): Promise<boolean> {
            const deleted = await window.api.deleteSkill(id)
            this.skills = this.skills.filter((s) => s.id !== id)
            recordDelete(
                record,
                deleted,
                () => this.restoreSkill(id),
                (r) => this.deleteSkill(id, r),
            )
            return deleted
        },

        async restoreSkill(id: string): Promise<boolean> {
            if (!(await window.api.restoreSkill(id))) return false
            this.skills = reconcile(this.skills, await window.api.getAllSkills())
            return true
        },

        /** Every experience in one read, for a push naming too many to read singly. */
        async loadWorkExperiences() {
            const experiences = await window.api.getAllWorkExperiences()
            this.workExperiences = reconcile(this.workExperiences, experiences)
            // As claimEntries: an entry moved onto a job is named only by that job.
            const onJobs = new Set(experiences.flatMap((e) => e.entries.map((n) => n.id)))
            if (this.standaloneEntries.some((n) => onJobs.has(n.id)))
                this.standaloneEntries = this.standaloneEntries.filter((n) => !onJobs.has(n.id))
        },

        /** Every contact in one read, for a push naming too many to read singly. */
        async loadContacts() {
            const contacts = await window.api.getAllContacts()
            const live = new Set(contacts.map((c) => c.id))
            // As the single read: a deleted contact's application links go with it.
            for (const c of this.contacts)
                if (!live.has(c.id)) useApplicationStore().dropContactLinks(c.id)
            this.contacts = reconcile(this.contacts, contacts)
        },

        /** Re-reads one experience and swaps it in, or appends it if new. Its
         *  entries and references are hydrated onto it, so a change among them
         *  has no smaller unit to refresh. */
        async refreshWorkExperience(id: string) {
            const experience = await window.api.getWorkExperience(id)
            placeRow(this.workExperiences, id, experience)
            if (experience) this.claimEntries(experience.entries, id)
        },

        async createWorkExperience(input: NewWorkExperience, record = recordUndo, imported?: true) {
            const id = await window.api.createWorkExperience(input, imported)
            await this.refreshWorkExperience(id)
            recordCreate(
                record,
                (r) => this.deleteWorkExperience(id, r),
                () => this.restoreWorkExperience(id),
            )
            return id
        },

        /** One write, so undo removes the job and its entries together. */
        async createWorkExperienceWithEntries(
            input: NewWorkExperienceWithEntries,
            record = recordUndo,
        ) {
            const experience = await window.api.createWorkExperienceWithEntries(input)
            const id = experience.id
            placeRow(this.workExperiences, id, experience)
            recordCreate(
                record,
                (r) => this.deleteWorkExperience(id, r),
                () => this.restoreWorkExperience(id),
            )
            // The job is saved by now; a failed suggestion reload must not read as a failed save.
            if (input.entries.length) await this.loadJournalEntryTypes().catch(() => undefined)
            return id
        },

        /** New and removed entries are one undo; edits aren't undoable (UNDO-3). */
        async saveWorkExperienceWithEntries(input: WorkExperienceSave, record = recordUndo) {
            const saved = await window.api.saveWorkExperienceWithEntries(input)
            const id = saved.experience.id
            placeRow(this.workExperiences, id, saved.experience)
            this.claimEntries(saved.experience.entries, id)
            await this.recordEntryChanges(saved, id, record)
            // As in createWorkExperienceWithEntries: the save already landed.
            await this.loadJournalEntryTypes().catch(() => undefined)
            return saved.experience
        },

        /** The outside-work interview's save, undone as a job's is (UNDO-4). */
        async saveStandaloneEntries(input: EntryChanges, record = recordUndo) {
            const saved = await window.api.saveStandaloneJournalEntries(input)
            this.standaloneEntries = reconcile(this.standaloneEntries, saved.entries)
            this.claimEntries(saved.entries, null)
            await this.recordEntryChanges(saved, null, record)
            await this.loadJournalEntryTypes().catch(() => undefined)
        },

        /** An interview save's new and removed entries, as one undo. */
        recordEntryChanges(
            saved: EntryChangesSaved,
            workExperienceId: string | null,
            record: RecordUndo,
        ) {
            return undoBatch((batch) => {
                for (const entryId of saved.createdIds) {
                    const ref = { id: entryId, workExperienceId }
                    recordCreate(
                        batch,
                        (r) => this.deleteJournalEntry(ref, r),
                        () => this.restoreJournalEntry(ref),
                    )
                }
                for (const entryId of saved.removedIds) {
                    const ref = { id: entryId, workExperienceId }
                    recordDelete(
                        batch,
                        true,
                        () => this.restoreJournalEntry(ref),
                        (r) => this.deleteJournalEntry(ref, r),
                    )
                }
                return Promise.resolve()
            }, record)
        },

        async updateWorkExperience(input: WorkExperienceUpdate) {
            const updated = await window.api.updateWorkExperience(input)
            const index = this.workExperiences.findIndex((e) => e.id === updated.id)
            if (index !== -1) this.workExperiences[index] = updated
            return updated
        },

        async deleteWorkExperience(id: string, record = recordUndo): Promise<boolean> {
            const deleted = await window.api.deleteWorkExperience(id)
            this.workExperiences = this.workExperiences.filter((e) => e.id !== id)
            recordDelete(
                record,
                deleted,
                () => this.restoreWorkExperience(id),
                (r) => this.deleteWorkExperience(id, r),
            )
            return deleted
        },

        async restoreWorkExperience(id: string): Promise<boolean> {
            if (!(await window.api.restoreWorkExperience(id))) return false
            await this.refreshWorkExperience(id)
            await this.loadJournalEntryTypes()
            return true
        },

        async loadJournalEntryTypes() {
            this.journalEntryTypes = await window.api.getJournalEntryTypes()
        },

        /** After a save that takes no type out of use: reloads the suggestions only for one they lack. */
        async loadNewEntryType(type: string) {
            if (!this.journalEntryTypes.includes(type)) await this.loadJournalEntryTypes()
        },

        // A short list, so it reloads whole like skills.
        async loadStandaloneEntries() {
            const entries = await window.api.getStandaloneJournalEntries()
            this.standaloneEntries = reconcile(this.standaloneEntries, entries)
            this.claimEntries(entries, null)
        },

        /** Drops freshly read entries from every other list: a push names only the list a moved entry joined. */
        claimEntries(entries: JournalEntry[], workExperienceId: string | null) {
            const ids = new Set(entries.map((n) => n.id))
            const elsewhere = (list: JournalEntry[]) => list.some((n) => ids.has(n.id))
            if (workExperienceId !== null && elsewhere(this.standaloneEntries))
                this.standaloneEntries = this.standaloneEntries.filter((n) => !ids.has(n.id))
            for (const e of this.workExperiences)
                if (e.id !== workExperienceId && elsewhere(e.entries))
                    e.entries = e.entries.filter((n) => !ids.has(n.id))
        },

        /** Where a held entry lives: its job's list, or the stand-alone one. */
        entriesOf(workExperienceId: string | null): JournalEntry[] | undefined {
            if (workExperienceId === null) return this.standaloneEntries
            return this.workExperiences.find((e) => e.id === workExperienceId)?.entries
        },

        // Filtered rather than spliced, as delete always did.
        dropEntry(id: string, workExperienceId: string | null) {
            if (workExperienceId === null) {
                this.standaloneEntries = this.standaloneEntries.filter((n) => n.id !== id)
                return
            }
            const experience = this.workExperiences.find((e) => e.id === workExperienceId)
            if (experience) experience.entries = experience.entries.filter((n) => n.id !== id)
        },

        async refreshEntryOwner(workExperienceId: string | null) {
            if (workExperienceId) await this.refreshWorkExperience(workExperienceId)
            else await this.loadStandaloneEntries()
        },

        async createJournalEntry(input: NewJournalEntry, record = recordUndo, imported?: true) {
            const id = await window.api.createJournalEntry(input, imported)
            await Promise.all([
                this.refreshEntryOwner(input.workExperienceId),
                this.loadNewEntryType(input.type),
            ])
            const entry = { id, workExperienceId: input.workExperienceId }
            recordCreate(
                record,
                (r) => this.deleteJournalEntry(entry, r),
                () => this.restoreJournalEntry(entry),
            )
            return id
        },

        /** Swapped in place: the update returns the written row. */
        async updateJournalEntry(input: JournalEntryUpdate) {
            const previous = [this.standaloneEntries, ...this.workExperiences.map((e) => e.entries)]
                .flat()
                .find((n) => n.id === input.id)?.type
            const updated = await window.api.updateJournalEntry(input)
            const entries = this.entriesOf(updated.workExperienceId)
            const index = entries?.findIndex((n) => n.id === updated.id) ?? -1
            // A changed type may have been the old one's last use, so the list is read again.
            const loads = [
                previous === updated.type
                    ? this.loadNewEntryType(updated.type)
                    : this.loadJournalEntryTypes(),
            ]
            if (entries && index !== -1) entries[index] = updated
            // Not in its list (moved, or not held yet): the re-read takes it from the list it left.
            else loads.push(this.refreshEntryOwner(updated.workExperienceId))
            await Promise.all(loads)
            return updated
        },

        async deleteJournalEntry(entry: JournalEntryRef, record = recordUndo): Promise<boolean> {
            const deleted = await window.api.deleteJournalEntry(entry.id)
            this.dropEntry(entry.id, entry.workExperienceId)
            await this.loadJournalEntryTypes()
            const ref = { id: entry.id, workExperienceId: entry.workExperienceId }
            recordDelete(
                record,
                deleted,
                () => this.restoreJournalEntry(ref),
                (r) => this.deleteJournalEntry(ref, r),
            )
            return deleted
        },

        async restoreJournalEntry(entry: JournalEntryRef): Promise<boolean> {
            if (!(await window.api.restoreJournalEntry(entry.id))) return false
            await Promise.all([
                this.refreshEntryOwner(entry.workExperienceId),
                this.loadJournalEntryTypes(),
            ])
            return true
        },

        async createEducation(input: NewEducation, record = recordUndo, imported?: true) {
            const id = await window.api.createEducation(input, imported)
            this.education = reconcile(this.education, await window.api.getAllEducation())
            recordCreate(
                record,
                (r) => this.deleteEducation(id, r),
                () => this.restoreEducation(id),
            )
            return id
        },

        async updateEducation(input: EducationUpdate) {
            const updated = await window.api.updateEducation(input)
            const index = this.education.findIndex((e) => e.id === updated.id)
            if (index !== -1) this.education[index] = updated
            return updated
        },

        async deleteEducation(id: string, record = recordUndo): Promise<boolean> {
            const deleted = await window.api.deleteEducation(id)
            this.education = this.education.filter((e) => e.id !== id)
            recordDelete(
                record,
                deleted,
                () => this.restoreEducation(id),
                (r) => this.deleteEducation(id, r),
            )
            return deleted
        },

        async restoreEducation(id: string): Promise<boolean> {
            if (!(await window.api.restoreEducation(id))) return false
            this.education = reconcile(this.education, await window.api.getAllEducation())
            return true
        },

        async createCertification(input: NewCertification, record = recordUndo, imported?: true) {
            const id = await window.api.createCertification(input, imported)
            this.certifications = reconcile(
                this.certifications,
                await window.api.getAllCertifications(),
            )
            recordCreate(
                record,
                (r) => this.deleteCertification(id, r),
                () => this.restoreCertification(id),
            )
            return id
        },

        async updateCertification(input: CertificationUpdate) {
            const updated = await window.api.updateCertification(input)
            const index = this.certifications.findIndex((c) => c.id === updated.id)
            if (index !== -1) this.certifications[index] = updated
            return updated
        },

        async deleteCertification(id: string, record = recordUndo): Promise<boolean> {
            const deleted = await window.api.deleteCertification(id)
            this.certifications = this.certifications.filter((c) => c.id !== id)
            recordDelete(
                record,
                deleted,
                () => this.restoreCertification(id),
                (r) => this.deleteCertification(id, r),
            )
            return deleted
        },

        async restoreCertification(id: string): Promise<boolean> {
            if (!(await window.api.restoreCertification(id))) return false
            this.certifications = reconcile(
                this.certifications,
                await window.api.getAllCertifications(),
            )
            return true
        },

        async createAward(input: NewAward, record = recordUndo, imported?: true) {
            const id = await window.api.createAward(input, imported)
            this.awards = reconcile(this.awards, await window.api.getAllAwards())
            recordCreate(
                record,
                (r) => this.deleteAward(id, r),
                () => this.restoreAward(id),
            )
            return id
        },

        async updateAward(input: AwardUpdate) {
            const updated = await window.api.updateAward(input)
            const index = this.awards.findIndex((a) => a.id === updated.id)
            if (index !== -1) this.awards[index] = updated
            return updated
        },

        async deleteAward(id: string, record = recordUndo): Promise<boolean> {
            const deleted = await window.api.deleteAward(id)
            this.awards = this.awards.filter((a) => a.id !== id)
            recordDelete(
                record,
                deleted,
                () => this.restoreAward(id),
                (r) => this.deleteAward(id, r),
            )
            return deleted
        },

        async restoreAward(id: string): Promise<boolean> {
            if (!(await window.api.restoreAward(id))) return false
            this.awards = reconcile(this.awards, await window.api.getAllAwards())
            return true
        },

        /** The reference picker passes noUndo: its contact is made ahead of the Add
         *  that is recorded. */
        async createContact(input: NewContact, record = recordUndo) {
            const id = await window.api.createContact(input)
            this.contacts = reconcile(this.contacts, await window.api.getAllContacts())
            // Redo is the delete's own undo, so references added since come back too.
            let deletion: UndoEntry | null = null
            record({
                undo: () => this.deleteContact(id, (entry) => (deletion = entry)),
                redo: () => deletion?.undo() ?? false,
            })
            return id
        },

        async updateContact(input: ContactUpdate) {
            this.replaceContact(await window.api.updateContact(input))
        },

        /** Swaps one contact in place, including inside every reference that
         *  holds it hydrated. */
        replaceContact(contact: Contact) {
            const index = this.contacts.findIndex((c) => c.id === contact.id)
            if (index !== -1) this.contacts[index] = contact
            for (const experience of this.workExperiences) {
                for (const ref of experience.references) {
                    if (ref.contact.id === contact.id) ref.contact = contact
                }
            }
        },

        /** The handler also stamps the contact's reference and application links. */
        async deleteContact(id: string, record = recordUndo): Promise<boolean> {
            const linked = this.workExperiences
                .filter((e) => e.references.some((r) => r.contact.id === id))
                .map((e) => e.id)
            const deleted = await window.api.deleteContact(id)
            useApplicationStore().dropContactLinks(id)
            this.contacts = this.contacts.filter((c) => c.id !== id)
            for (const experience of this.workExperiences) {
                experience.references = experience.references.filter((r) => r.contact.id !== id)
            }
            recordDelete(
                record,
                deleted,
                () => this.restoreContact(id, linked),
                (r) => this.deleteContact(id, r),
            )
            return deleted
        },

        /** `experienceIds` are the jobs it was on, refreshed for the links the
         *  handler brings back. Its application links come back with the push. */
        async restoreContact(id: string, experienceIds: string[] = []): Promise<boolean> {
            if (!(await window.api.restoreContact(id))) return false
            const [contacts] = await Promise.all([
                window.api.getAllContacts(),
                ...experienceIds.map((e) => this.refreshWorkExperience(e)),
            ])
            this.contacts = reconcile(this.contacts, contacts)
            return true
        },

        async pickContactPhoto(id: string) {
            const contact = await window.api.pickContactPhoto(id)
            if (contact) this.replaceContact(contact)
            return contact
        },

        async clearContactPhoto(id: string) {
            this.replaceContact(await window.api.clearContactPhoto(id))
        },

        async addWorkExperienceReference(input: NewWorkExperienceReference, record = recordUndo) {
            const experienceId = input.workExperienceId
            const id = await window.api.createWorkExperienceReference(input)
            await this.refreshWorkExperience(experienceId)
            recordCreate(
                record,
                (r) => this.removeWorkExperienceReference(experienceId, id, r),
                () => this.restoreWorkExperienceReference(experienceId, id),
            )
            return id
        },

        async updateWorkExperienceReference(input: WorkExperienceReferenceUpdate) {
            const updated = await window.api.updateWorkExperienceReference(input)
            const refs = this.workExperiences.find(
                (e) => e.id === updated.workExperienceId,
            )?.references
            const index = refs?.findIndex((r) => r.id === updated.id) ?? -1
            if (refs && index !== -1) refs[index] = updated
            return updated
        },

        /** Removes the link only; the contact stays. */
        async removeWorkExperienceReference(
            workExperienceId: string,
            id: string,
            record = recordUndo,
        ): Promise<boolean> {
            const deleted = await window.api.deleteWorkExperienceReference(id)
            const experience = this.workExperiences.find((e) => e.id === workExperienceId)
            if (experience) {
                experience.references = experience.references.filter((r) => r.id !== id)
            }
            recordDelete(
                record,
                deleted,
                () => this.restoreWorkExperienceReference(workExperienceId, id),
                (r) => this.removeWorkExperienceReference(workExperienceId, id, r),
            )
            return deleted
        },

        async restoreWorkExperienceReference(
            workExperienceId: string,
            id: string,
        ): Promise<boolean> {
            if (!(await window.api.restoreWorkExperienceReference(id))) return false
            await this.refreshWorkExperience(workExperienceId)
            return true
        },
    },
})
