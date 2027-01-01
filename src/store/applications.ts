// Application trackers with their listings, timeline steps, pros/cons, documents and people,
// held as one map per table and joined back into trackers (see applicationTables.ts).
import { defineStore } from 'pinia'
import type {
    ApplicationContactUpdate,
    ApplicationProCon,
    ApplicationQuestion,
    ApplicationTracker,
    ApplicationTrackerStatus,
    ApplicationTrackerUpdate,
    Compensation,
    JobListing,
    NewApplication,
    NewApplicationContact,
    NewApplicationDocument,
    NewApplicationDocumentLink,
    NewApplicationProCon,
    NewApplicationQuestion,
    NewApplicationTrackerStatus,
    NewCompensation,
    NewJobListing,
    PaySlot,
    PayWrite,
    TrackerPartIds,
    TrackerPartKind,
} from '../models'
import {
    acceptsOffer,
    compareStatuses,
    isStatusComplete,
    statusUpdateOf,
} from '../shared/applicationStatus'
import { statusDate } from '../shared/applicationStats'
import { applicationTrackerUpdateOf } from '../shared/applicationTracker'
import type { ChangeTable, DataChanges } from '../shared/dataChanges'
import { samePick, type ResumeSentPick } from '../drafts/resumeSent'
import type { DocumentKind } from '../shared/documents'
import { jobListingUpdateOf } from '../shared/jobListing'
import { prosConsFor, prosConsWeighed, type ProConEntry } from '../shared/prosCons'
import { payCurrency as pickPayCurrency, payCurrencyLabel } from '../shared/compensation'
import { closedTabOf } from '../composables/tabLayout'
import { defaultApplicationFilter } from '../composables/applicationFilter'
import { catchUpNow } from '../composables/now'
import { noUndo, recordUndo, type RecordUndo } from '../composables/undo'
import { useCompanyStore } from './companies'
import { useJobSearchStore } from './jobSearches'
import { useSettingsStore } from './settings'
import { useTabStore } from './tabs'
import {
    dropChild,
    emptyTables,
    joinTracker,
    placeTracker,
    placeTrackerParts,
    putChild,
    putListing,
    putStep,
    replaceTable,
    stepOf,
    tablesOf,
    TABLE_NAMES,
} from './applicationTables'
import { recordCreate, recordDelete, revealing } from './undoable'
import { useUserStore } from './user'
import { t } from '../i18n'

/** The step drawn just before `statusId`, so a restore can put it back after it:
 *  null when it is first, undefined when it isn't there. */
function stepBefore(tracker: ApplicationTracker | undefined, statusId: string) {
    const steps = [...(tracker?.statuses ?? [])].sort(compareStatuses)
    const index = steps.findIndex((s) => s.id === statusId)
    return index === -1 ? undefined : (steps[index - 1]?.id ?? null)
}

/** Entries that first open the tracker they change. */
function revealingTracker(record: RecordUndo, trackerId: string) {
    return revealing(record, () => useTabStore().revealApplicationTracker(trackerId))
}

/** A listing or step that holds pay, as the undo of removing it sees it. */
interface PayOwner<T extends { compensation: Compensation | null }> {
    /** Where the restore puts the package back. */
    slot: PaySlot
    /** Read from the api, not the store, so pay linked from elsewhere is seen. */
    read: () => Promise<T | null>
    /** Puts the read owner in the store. */
    place: (written: T) => unknown
    unlink: (owner: T, record: RecordUndo) => Promise<unknown>
}

/** Undo restores the package into its slot in one write (see RestoreCompensationInto). */
function recordPayDelete<T extends { compensation: Compensation | null }>(
    record: RecordUndo,
    payId: string,
    owner: PayOwner<T>,
) {
    recordDelete(
        record,
        true,
        async () => {
            if (!(await window.api.restoreCompensationInto(owner.slot, payId))) return false
            const written = await owner.read()
            if (written) await owner.place(written)
            return true
        },
        async (r) => {
            const held = await owner.read()
            if (held?.compensation?.id !== payId) return false
            await owner.unlink(held, r)
            return true
        },
    )
}

/** Which version of a listing a loaded description belongs to. */
export const listingStamp = (listing: { objectCreated: Date; objectUpdated: Date | null }) =>
    (listing.objectUpdated ?? listing.objectCreated).getTime()

interface LoadedDescription {
    stamp: number
    text: string | null
}

const noDescriptions = (): Record<string, LoadedDescription> => ({})
const noStamps = (): Record<string, number> => ({})

/** Past this many, one read of every tracker beats a read each (an import). */
const MAX_SINGLE_READS = 25

/** Push names differ from tracker field names, which `getParts` takes. */
const PART_KIND_OF = [
    ['applicationTrackerStatus', 'statuses'],
    ['applicationProCon', 'prosCons'],
    ['applicationQuestion', 'questions'],
    ['applicationDocument', 'documents'],
    ['applicationContact', 'contacts'],
] as const satisfies readonly (readonly [ChangeTable, TrackerPartKind])[]

export const useApplicationStore = defineStore('applications', {
    state: () => ({
        ...emptyTables(),
        /** The applications page header. Session-only. */
        applicationFilter: defaultApplicationFilter(),
        /** The tracker the offer-accepted dialog is showing, if any. */
        celebrating: null as string | null,
        /** Home's Add was clicked; the applications page opens its Add dialog and clears this. */
        addRequested: false,
        /** Descriptions loaded so far, by listing id, each as of the listing's stamp
         *  when read: tracker reads leave them out (sc-474). */
        descriptions: noDescriptions(),
        /** Description reads in flight, by listing id, so two views opening one listing read it once. */
        descriptionReads: noStamps(),
    }),
    getters: {
        /** Every tracker held, hydrated. One whose search isn't loaded yet is left out. */
        applicationTrackers(state): ApplicationTracker[] {
            const sources = {
                companies: useCompanyStore().companyById,
                searches: useJobSearchStore().jobSearchById,
            }
            const trackers: ApplicationTracker[] = []
            for (const row of Object.values(state.trackers)) {
                const tracker = joinTracker(state, row, sources)
                if (tracker) trackers.push(tracker)
            }
            return trackers
        },

        trackerById(): Map<string, ApplicationTracker> {
            return new Map(this.applicationTrackers.map((t) => [t.id, t]))
        },

        /** A tracker's own pros and cons plus the rules it matches. */
        prosConsOf() {
            return (tracker: ApplicationTracker, now: Date = new Date()): ProConEntry[] => {
                return prosConsFor(tracker.prosCons, useSettingsStore().proConRules, {
                    tracker,
                    company: useCompanyStore().companyOf(tracker.jobListing.company),
                    autoComplete: useUserStore().autoCompleteStatuses,
                    currency: this.payCurrency,
                    labelCurrency: this.payRuleCurrency,
                    now,
                })
            }
        },

        /** `prosConsOf` as sides and weights only, for the cards' counts and the score sort. */
        prosConsWeighedOf() {
            return (tracker: ApplicationTracker, now: Date): ReturnType<typeof prosConsWeighed> => {
                return prosConsWeighed(tracker.prosCons, useSettingsStore().proConRules, {
                    tracker,
                    company: useCompanyStore().companyOf(tracker.jobListing.company),
                    autoComplete: useUserStore().autoCompleteStatuses,
                    currency: this.payCurrency,
                    now,
                })
            }
        },

        /** The currency pay rule titles name, null while one currency is in play. */
        payRuleCurrency(): string | null {
            const user = useUserStore()
            return payCurrencyLabel(
                this.activeApplicationTrackers,
                user.user?.currency ?? null,
                user.autoCompleteStatuses,
                new Date(),
            )
        },

        /** The currency pay is sorted and pay rules match in, as Home's pay spread shows it. */
        payCurrency(): string | null {
            const user = useUserStore()
            return pickPayCurrency(
                this.activeApplicationTrackers,
                user.user?.currency ?? null,
                user.autoCompleteStatuses,
                new Date(),
            )
        },

        /** A tracker's document links, empty when it isn't loaded. */
        documentsOf() {
            return (trackerId: string) => this.trackerById.get(trackerId)?.documents ?? []
        },

        /** A held listing's description, or undefined until it is loaded for the
         *  listing as held now: any edit to the listing makes it stale. */
        descriptionOf(state) {
            return (listingId: string): string | null | undefined => {
                const row = state.listings[listingId]
                const loaded = state.descriptions[listingId]
                return row && loaded?.stamp === listingStamp(row) ? loaded.text : undefined
            }
        },

        applicationCountByJobSearch(): Record<string, number> {
            const counts: Record<string, number> = {}
            for (const t of this.applicationTrackers)
                counts[t.jobSearchId] = (counts[t.jobSearchId] ?? 0) + 1
            return counts
        },

        activeApplicationTrackers(): ApplicationTracker[] {
            const active = useJobSearchStore().activeJobSearchId
            return this.applicationTrackers.filter((t) => t.jobSearchId === active)
        },
    },
    actions: {
        async loadApplications() {
            this.setApplicationTrackers(await window.api.getAllApplicationTrackers())
        },

        /** Replaces every table from a full read, one replace each. */
        setApplicationTrackers(trackers: ApplicationTracker[]) {
            const fresh = tablesOf(trackers)
            for (const table of TABLE_NAMES) replaceTable(this.$state, table, fresh)
            catchUpNow(Object.values(this.steps).map(statusDate))
        },

        /** Re-reads the trackers a push names, and only the parts it names of the
         *  rest (sc-451); the join reads searches and companies itself. */
        async applyChanges(changes: DataChanges) {
            const trackerIds = changes.applicationTracker ?? []
            // Through refresh, not loadApplications, so a tracker deleted elsewhere also loses its tab.
            if (trackerIds.length > MAX_SINGLE_READS)
                return this.refreshApplicationTrackers(trackerIds)
            const asked: TrackerPartIds = {}
            for (const [table, kind] of PART_KIND_OF) {
                const ids = changes[table]
                if (ids?.length) asked[kind] = ids
            }
            const listingIds = changes.jobListing ?? []
            const [parts, listings] = await Promise.all([
                Object.keys(asked).length ? window.api.getApplicationTrackerParts(asked) : null,
                Promise.all(listingIds.map((id) => window.api.getJobListing(id))),
                this.refreshApplicationTrackers(trackerIds),
            ])
            // A tracker re-read above already holds its parts as of that read.
            if (parts) {
                placeTrackerParts(this.$state, parts, new Set(trackerIds))
                catchUpNow(Object.values(this.steps).map(statusDate))
            }
            // A listing goes only with its tracker, whose own push drops it.
            for (const listing of listings) if (listing) putListing(this.$state, listing)
        },

        async refreshApplicationTracker(trackerId: string) {
            await this.refreshApplicationTrackers([trackerId])
        },

        /** Re-reads trackers and their listings, adding new ones and dropping those
         *  the api no longer returns. A tracker is the smallest unit: its steps,
         *  listing and the rest come hydrated on it. */
        async refreshApplicationTrackers(ids: string[]) {
            if (!ids.length) return
            if (ids.length > MAX_SINGLE_READS) {
                await this.loadApplications()
            } else {
                const trackers = await Promise.all(
                    ids.map((id) => window.api.getApplicationTracker(id)),
                )
                ids.forEach((id, i) => this.placeApplicationTracker(id, trackers[i]))
            }
            // A delete made outside this window shows up here as a tracker the api no longer returns.
            useTabStore().dropDeadTabs()
        },

        /** Swaps a tracker and every row it owns in by id; null removes them. */
        placeApplicationTracker(id: string, tracker: ApplicationTracker | null) {
            placeTracker(this.$state, id, tracker)
            if (tracker) catchUpNow(tracker.statuses.map(statusDate))
        },

        /** The Add modal's save. Leaves the tabs alone; the page opens it.
         *  `compensation` is the listing's stated pay, created with it. */
        async createApplication(
            jobListing: NewJobListing,
            compensation: NewCompensation | null = null,
            options: Pick<NewApplication, 'savedAt' | 'applied' | 'newCompany' | 'origin'> = {},
            record = recordUndo,
        ) {
            const jobSearchId = useJobSearchStore().activeJobSearchId
            if (!jobSearchId) throw new Error(t('store.applications.noActiveJobSearch'))

            const id = await window.api.createApplication({
                jobSearchId,
                jobListing,
                compensation,
                ...options,
            })
            const tracker = await window.api.getApplicationTracker(id)
            if (!tracker) throw new Error(`applicationTracker ${id} not found after create`)

            const createdCompany = options.newCompany ? tracker.jobListing.company?.id : undefined
            if (createdCompany) {
                const companyStore = useCompanyStore()
                await companyStore.loadCompanies()
                // As NewCompanyModal: nothing else would look the logo up before the next launch.
                if (options.newCompany?.url)
                    void companyStore.resolveCompanyLogo(createdCompany).catch(() => {})
                // Recorded first, so an undo takes the application before its company.
                recordCreate(
                    record,
                    () => companyStore.replayCompanyDelete(createdCompany),
                    () => companyStore.restoreCompany(createdCompany),
                )
            }
            this.placeApplicationTracker(id, tracker)
            recordCreate(
                record,
                () => this.replayApplicationTrackerDelete(id),
                () => this.restoreApplicationTracker(id),
            )
            return id
        },

        async setApplicationTrackerFavorite(id: string, favorite: boolean) {
            await window.api.setApplicationTrackerFavorite(id, favorite)
            const row = this.trackers[id]
            if (row) this.trackers[id] = { ...row, favorite }
        },

        /** Takes its listing with it. */
        async deleteApplicationTracker(
            id: string,
            record = recordUndo,
            replay?: true,
        ): Promise<boolean> {
            const tabs = useTabStore()
            const row = this.trackers[id]
            const layout = row && tabs.applicationTabs[row.jobSearchId]
            const tab = layout ? closedTabOf(layout, id) : null
            const deleted = await window.api.deleteApplicationTracker(id, replay)
            this.placeApplicationTracker(id, null)
            tabs.removeDeletedTracker(id, deleted ? tab : null)
            recordDelete(
                record,
                deleted,
                () => this.restoreApplicationTracker(id),
                () => this.replayApplicationTrackerDelete(id),
            )
            return deleted
        },

        /** An undo's or redo's delete: refused while the application has unsaved edits, which
         *  nothing could bring back (sc-187). */
        async replayApplicationTrackerDelete(id: string): Promise<boolean> {
            if (useTabStore().dirtyApplicationTabs.has(id)) return false
            return this.deleteApplicationTracker(id, noUndo, true)
        },

        /** Back in the lists, and in its tab if the delete closed one. */
        async restoreApplicationTracker(id: string): Promise<boolean> {
            if (!(await window.api.restoreApplicationTracker(id))) return false
            const tracker = await window.api.getApplicationTracker(id)
            if (!tracker) return false
            this.placeApplicationTracker(id, tracker)
            useTabStore().reopenRestoredTracker(id, tracker.jobSearchId)
            return true
        },

        async updateApplicationTracker(tracker: ApplicationTrackerUpdate) {
            const updated = await window.api.updateApplicationTracker(
                applicationTrackerUpdateOf(tracker),
            )
            if (this.trackers[updated.id]) this.placeApplicationTracker(updated.id, updated)
        },

        /** Reads the description for the listing as held now, unless it is loaded
         *  or already being read. */
        async loadListingDescription(listingId: string) {
            const row = this.listings[listingId]
            if (!row) return
            const stamp = listingStamp(row)
            if (this.descriptions[listingId]?.stamp === stamp) return
            if (this.descriptionReads[listingId] === stamp) return
            this.descriptionReads[listingId] = stamp
            try {
                const text = (await window.api.getJobListingDescription(listingId)) ?? null
                const held = this.listings[listingId]
                // An edit landed meanwhile: the read may be either version, so the view asks again.
                if (held && listingStamp(held) === stamp) {
                    this.descriptions[listingId] = { stamp, text }
                }
            } finally {
                if (this.descriptionReads[listingId] === stamp)
                    delete this.descriptionReads[listingId]
            }
        },

        /** Only removing the pay is undoable: the rest is a form's Save. Without a
         *  `description` the write leaves it alone. */
        async updateJobListing(
            jobListing: JobListing & { description?: string | null },
            pay?: PayWrite,
            record = recordUndo,
        ) {
            const input = jobListingUpdateOf(jobListing)
            // A write without one kept the column, so a loaded description carries over.
            const text =
                input.description !== undefined
                    ? input.description
                    : this.descriptionOf(jobListing.id)
            const placeWritten = (written: JobListing) => {
                putListing(this.$state, written)
                // What was sent or kept is what is stored, so the pane needn't read it back.
                if (text !== undefined && this.listings[written.id]) {
                    this.descriptions[written.id] = { stamp: listingStamp(written), text }
                }
            }
            if (pay === undefined) {
                placeWritten(await window.api.updateJobListing(input))
                return
            }
            const saved = await window.api.saveJobListingWithPay(input, pay)
            placeWritten(saved.owner)
            const removed = saved.removedCompensationId
            if (!removed) return
            const listingId = jobListing.id
            const trackerId = Object.values(this.trackers).find(
                (t) => t.jobListingId === listingId,
            )?.id
            recordPayDelete(trackerId ? revealingTracker(record, trackerId) : record, removed, {
                slot: { listingId },
                read: () => window.api.getJobListing(listingId),
                place: (written) => putListing(this.$state, written),
                unlink: (listing, r) => this.updateJobListing(listing, null, r),
            })
        },

        /**
         * Opens the offer-accepted dialog when this write accepted an offer on a
         * tracker that never showed it. Called after the save, never awaited by
         * it: the stamp is written in the background.
         */
        celebrateIfAccepted(
            trackerId: string,
            before: ApplicationTrackerStatus | undefined,
            after: ApplicationTrackerStatus | undefined,
        ) {
            const row = this.trackers[trackerId]
            if (!row || !after || row.celebratedAt) return
            if (!acceptsOffer(before, after, useUserStore().autoCompleteStatuses, new Date())) {
                return
            }
            const stamp = new Date()
            this.trackers[trackerId] = { ...row, celebratedAt: stamp }
            this.celebrating = trackerId
            window.api.markApplicationTrackerCelebrated(trackerId).catch((err: unknown) => {
                console.error('[celebration] not recorded:', err)
                const current = this.trackers[trackerId]
                // Match the DB so the store doesn't claim a stamp that never saved; leave a newer one alone
                if (current?.celebratedAt === stamp)
                    this.trackers[trackerId] = { ...current, celebratedAt: null }
            })
        },

        async createApplicationTrackerStatus(
            input: NewApplicationTrackerStatus,
            record = recordUndo,
        ) {
            const trackerId = input.applicationTrackerId
            const id = await window.api.createApplicationTrackerStatus(input)
            await this.refreshApplicationTracker(trackerId)
            this.celebrateIfAccepted(
                trackerId,
                undefined,
                this.trackerById.get(trackerId)?.statuses.find((s) => s.id === id),
            )
            let after: string | null | undefined
            const recordHere = revealingTracker(record, trackerId)
            recordHere({
                undo: () => {
                    after = stepBefore(this.trackerById.get(trackerId), id)
                    return this.deleteApplicationTrackerStatus(trackerId, id, noUndo)
                },
                redo: () => this.restoreApplicationTrackerStatus(trackerId, id, after),
            })
            return id
        },

        /** Swaps the one status in place rather than refetching the tracker:
         *  the update channel returns the written row, and a full refresh on
         *  every click of a timeline step reads as a flicker. A new date can
         *  renumber the other steps, so that one refetches. */
        async updateApplicationTrackerStatus(trackerId: string, status: ApplicationTrackerStatus) {
            const updated = await window.api.updateApplicationTrackerStatus(statusUpdateOf(status))
            return this.placeWrittenStatus(trackerId, updated)
        },

        /** The store's side of a step write, split out for the pay undo (see PayOwner). */
        async placeWrittenStatus(trackerId: string, updated: ApplicationTrackerStatus) {
            if (!this.trackers[trackerId]) return updated
            const previous = stepOf(this.$state, updated.id)
            const before = previous?.eventDate?.getTime()
            if (updated.eventDate && updated.eventDate.getTime() !== before) {
                await this.refreshApplicationTracker(trackerId)
            } else if (previous) putStep(this.$state, updated)
            this.celebrateIfAccepted(trackerId, previous, updated)
            return updated
        },

        /** `fromCompany` false marks a counter; only removal is undoable, since an edit is a form's Save. */
        async setApplicationTrackerStatusPay(
            trackerId: string,
            status: ApplicationTrackerStatus,
            pay: PayWrite,
            fromCompany: boolean,
            record = recordUndo,
        ) {
            const saved = await window.api.saveApplicationTrackerStatusWithPay(
                statusUpdateOf({ ...status, compensationFromCompany: fromCompany }),
                pay,
            )
            const removed = saved.removedCompensationId
            // Recorded before the store catches up: the removal is written even if that read fails.
            if (removed) {
                recordPayDelete(revealingTracker(record, trackerId), removed, {
                    slot: { stepId: status.id, fromCompany: status.compensationFromCompany },
                    read: () => window.api.getApplicationTrackerStatus(status.id),
                    place: (written) => this.placeWrittenStatus(trackerId, written),
                    unlink: (step, r) =>
                        this.setApplicationTrackerStatusPay(trackerId, step, null, fromCompany, r),
                })
            }
            await this.placeWrittenStatus(trackerId, saved.owner)
        },

        /** Drops a step before `beforeId`, or at the end. See MoveApplicationTrackerStatus. */
        async moveApplicationTrackerStatus(
            trackerId: string,
            statusId: string,
            beforeId: string | null,
            clearDate: boolean,
        ) {
            await window.api.moveApplicationTrackerStatus(statusId, beforeId, clearDate)
            await this.refreshApplicationTracker(trackerId)
        },

        /**
         * Clicking a step sets `completed` explicitly, to the opposite of what
         * the step currently reads as — not to the opposite of the stored
         * value. With auto-complete on, a past-dated step shows as done with
         * `completed` still null, and toggling the raw field would leave it
         * looking unchanged.
         */
        async toggleApplicationTrackerStatusComplete(
            trackerId: string,
            status: ApplicationTrackerStatus,
            now: Date = new Date(),
        ) {
            const auto = useUserStore().autoCompleteStatuses
            const completed = !isStatusComplete(status, auto, now)
            return this.updateApplicationTrackerStatus(trackerId, { ...status, completed })
        },

        /** All or none, in one transaction. */
        async markApplicationTrackerStatusesComplete(
            trackerId: string,
            statuses: ApplicationTrackerStatus[],
        ) {
            const updated = await window.api.markApplicationTrackerStatusesComplete(
                statuses.map((s) => s.id),
                true,
            )
            if (!this.trackers[trackerId]) return
            for (const status of updated) {
                const previous = stepOf(this.$state, status.id)
                if (previous) putStep(this.$state, status)
                this.celebrateIfAccepted(trackerId, previous, status)
            }
        },

        async deleteApplicationTrackerStatus(
            trackerId: string,
            statusId: string,
            record = recordUndo,
        ): Promise<boolean> {
            let after = stepBefore(this.trackerById.get(trackerId), statusId)
            const deleted = await window.api.deleteApplicationTrackerStatus(statusId)
            await this.refreshApplicationTracker(trackerId)
            recordDelete(
                revealingTracker(record, trackerId),
                deleted,
                () => this.restoreApplicationTrackerStatus(trackerId, statusId, after),
                (r) => {
                    after = stepBefore(this.trackerById.get(trackerId), statusId)
                    return this.deleteApplicationTrackerStatus(trackerId, statusId, r)
                },
            )
            return deleted
        },

        /**
         * Takes the timeline back to a step by deleting `laterIds`, every step after it as the user
         * was shown them, as one undo. Rejects, deleting nothing, when the timeline has changed since.
         */
        async deleteApplicationTrackerStatusesAfter(
            trackerId: string,
            statusId: string,
            laterIds: readonly string[],
            record = recordUndo,
        ): Promise<boolean> {
            // A copy, since a component's reactive array can't cross to main.
            const removed = await window.api.deleteApplicationTrackerStatusesAfter(statusId, [
                ...laterIds,
            ])
            // Recorded before the store catches up: the steps are gone even if that read fails.
            recordDelete(
                revealingTracker(record, trackerId),
                removed.length > 0,
                () => this.restoreApplicationTrackerStatusesAfter(trackerId, statusId, removed),
                (r) => this.deleteApplicationTrackerStatusesAfter(trackerId, statusId, removed, r),
            )
            await this.refreshApplicationTracker(trackerId)
            return removed.length > 0
        },

        async restoreApplicationTrackerStatusesAfter(
            trackerId: string,
            statusId: string,
            laterIds: string[],
        ): Promise<boolean> {
            if (!(await window.api.restoreApplicationTrackerStatusesAfter(statusId, laterIds)))
                return false
            await this.refreshApplicationTracker(trackerId)
            return true
        },

        /** `after` is the step it went after; see RestoreApplicationTrackerStatus. */
        async restoreApplicationTrackerStatus(
            trackerId: string,
            statusId: string,
            after?: string | null,
        ): Promise<boolean> {
            if (!(await window.api.restoreApplicationTrackerStatus(statusId, after))) return false
            await this.refreshApplicationTracker(trackerId)
            return true
        },

        async createApplicationProCon(input: NewApplicationProCon, record = recordUndo) {
            const trackerId = input.applicationTrackerId
            const id = await window.api.createApplicationProCon(input)
            await this.refreshApplicationTracker(trackerId)
            recordCreate(
                revealingTracker(record, trackerId),
                (r) => this.deleteApplicationProCon(trackerId, id, r),
                () => this.restoreApplicationProCon(trackerId, id),
            )
            return id
        },

        async updateApplicationProCon(trackerId: string, item: ApplicationProCon) {
            const updated = await window.api.updateApplicationProCon(item)
            putChild(this.$state, trackerId, 'proConIds', updated)
        },

        async deleteApplicationProCon(
            trackerId: string,
            id: string,
            record = recordUndo,
        ): Promise<boolean> {
            const deleted = await window.api.deleteApplicationProCon(id)
            dropChild(this.$state, trackerId, 'proConIds', id)
            recordDelete(
                revealingTracker(record, trackerId),
                deleted,
                () => this.restoreApplicationProCon(trackerId, id),
                (r) => this.deleteApplicationProCon(trackerId, id, r),
            )
            return deleted
        },

        async restoreApplicationProCon(trackerId: string, id: string): Promise<boolean> {
            if (!(await window.api.restoreApplicationProCon(id))) return false
            await this.refreshApplicationTracker(trackerId)
            return true
        },

        async createApplicationQuestion(input: NewApplicationQuestion, record = recordUndo) {
            const trackerId = input.applicationTrackerId
            const id = await window.api.createApplicationQuestion(input)
            await this.refreshApplicationTracker(trackerId)
            recordCreate(
                revealingTracker(record, trackerId),
                (r) => this.deleteApplicationQuestion(trackerId, id, r),
                () => this.restoreApplicationQuestion(trackerId, id),
            )
            return id
        },

        /** No undo: the answer autosaves as it is typed, so each save would be one. */
        async updateApplicationQuestion(trackerId: string, item: ApplicationQuestion) {
            const updated = await window.api.updateApplicationQuestion(item)
            putChild(this.$state, trackerId, 'questionIds', updated)
            return updated
        },

        async deleteApplicationQuestion(
            trackerId: string,
            id: string,
            record = recordUndo,
        ): Promise<boolean> {
            const deleted = await window.api.deleteApplicationQuestion(id)
            dropChild(this.$state, trackerId, 'questionIds', id)
            recordDelete(
                revealingTracker(record, trackerId),
                deleted,
                () => this.restoreApplicationQuestion(trackerId, id),
                (r) => this.deleteApplicationQuestion(trackerId, id, r),
            )
            return deleted
        },

        async restoreApplicationQuestion(trackerId: string, id: string): Promise<boolean> {
            if (!(await window.api.restoreApplicationQuestion(id))) return false
            await this.refreshApplicationTracker(trackerId)
            return true
        },

        async addApplicationContact(input: NewApplicationContact, record = recordUndo) {
            const trackerId = input.applicationTrackerId
            const id = await window.api.createApplicationContact(input)
            await this.refreshApplicationTracker(trackerId)
            recordCreate(
                revealingTracker(record, trackerId),
                (r) => this.removeApplicationContact(trackerId, id, r),
                () => this.restoreApplicationContact(trackerId, id),
            )
            return id
        },

        async updateApplicationContact(input: ApplicationContactUpdate) {
            const updated = await window.api.updateApplicationContact(input)
            putChild(this.$state, updated.applicationTrackerId, 'contactIds', updated)
            return updated
        },

        /** Removes the link only; the contact stays. */
        async removeApplicationContact(
            trackerId: string,
            id: string,
            record = recordUndo,
        ): Promise<boolean> {
            const deleted = await window.api.deleteApplicationContact(id)
            dropChild(this.$state, trackerId, 'contactIds', id)
            recordDelete(
                revealingTracker(record, trackerId),
                deleted,
                () => this.restoreApplicationContact(trackerId, id),
                (r) => this.removeApplicationContact(trackerId, id, r),
            )
            return deleted
        },

        /** Drops a deleted contact's links, which its delete stamped, as the contact leaves the journal. */
        dropContactLinks(contactId: string) {
            for (const link of Object.values(this.contacts))
                if (link.contactId === contactId)
                    dropChild(this.$state, link.applicationTrackerId, 'contactIds', link.id)
        },

        async restoreApplicationContact(trackerId: string, id: string): Promise<boolean> {
            if (!(await window.api.restoreApplicationContact(id))) return false
            await this.refreshApplicationTracker(trackerId)
            return true
        },

        async linkApplicationDocument(input: NewApplicationDocumentLink) {
            const id = await window.api.linkApplicationDocument(input)
            await this.refreshApplicationTracker(input.applicationTrackerId)
            return id
        },

        async createApplicationDocument(input: NewApplicationDocument) {
            const file = await window.api.createApplicationDocument(input)
            await this.refreshApplicationTracker(input.applicationTrackerId)
            return file
        },

        /** Null when the dialog was cancelled. */
        async linkApplicationFile(trackerId: string, kind: DocumentKind) {
            const id = await window.api.linkApplicationFile(trackerId, kind)
            if (id) await this.refreshApplicationTracker(trackerId)
            return id
        },

        async unlinkApplicationDocument(
            trackerId: string,
            id: string,
            record = recordUndo,
        ): Promise<boolean> {
            const deleted = await window.api.deleteApplicationDocument(id)
            dropChild(this.$state, trackerId, 'documentIds', id)
            recordDelete(
                revealingTracker(record, trackerId),
                deleted,
                () => this.restoreApplicationDocument(trackerId, id),
                (r) => this.unlinkApplicationDocument(trackerId, id, r),
            )
            return deleted
        },

        /** Marks a link sent, keeping the document's current version (sc-259); false clears it. */
        async setApplicationDocumentSent(
            trackerId: string,
            id: string,
            sent: boolean,
            from?: 'applied_step',
        ) {
            const updated = await window.api.setApplicationDocumentSent(id, sent, from)
            putChild(this.$state, trackerId, 'documentIds', updated)
            return updated
        },

        /** The Applied step's pick: marks `pick` sent, linking a folder document first, then unmarks `replacing`. */
        async setResumeSent(
            trackerId: string,
            pick: ResumeSentPick | null,
            replacing: ResumeSentPick | null,
        ) {
            if (samePick(pick, replacing)) return
            if (pick) {
                const linkId =
                    pick.type === 'link'
                        ? pick.id
                        : await this.linkApplicationDocument({
                              applicationTrackerId: trackerId,
                              kind: 'resume',
                              path: pick.path,
                          })
                await this.setApplicationDocumentSent(trackerId, linkId, true, 'applied_step')
            }
            // After the new mark, so a failure never leaves neither marked.
            if (replacing?.type === 'link')
                await this.setApplicationDocumentSent(trackerId, replacing.id, false)
        },

        async restoreApplicationDocument(trackerId: string, id: string): Promise<boolean> {
            if (!(await window.api.restoreApplicationDocument(id))) return false
            await this.refreshApplicationTracker(trackerId)
            return true
        },
    },
})
