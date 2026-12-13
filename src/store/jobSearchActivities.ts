// Held whole and re-read on every write (sc-499), so local, undo and pushed changes land alike.
import { defineStore } from 'pinia'
import { recordUndo, type RecordUndo } from '../composables/undo'
import type { JobSearchActivity, JobSearchActivityUpdate, NewJobSearchActivity } from '../models'
import type { DataChanges } from '../shared/dataChanges'
import { reconcile } from './reconcile'
import { useSaveStatusStore } from './saveStatus'
import { recordCreate, recordDelete } from './undoable'

export const useJobSearchActivityStore = defineStore('jobSearchActivities', {
    state: () => ({
        activities: [] as JobSearchActivity[],
    }),
    actions: {
        async loadActivities() {
            const activities = await window.api.getAllJobSearchActivities()
            this.activities = reconcile(this.activities, activities)
        },

        /** Ignores a failed re-read after a write that landed, which would otherwise look like a
         *  failed save and a retry log it twice (sc-654); the write's data:changed push re-reads. */
        async reloadIgnoringFailure() {
            await this.loadActivities().catch(() => undefined)
        },

        async applyChanges(changes: DataChanges) {
            // A search's delete or restore takes its activities with it, announced as the search.
            if (changes.jobSearchActivity?.length || changes.jobSearch?.length)
                await this.loadActivities()
        },

        async createActivity(input: NewJobSearchActivity, record: RecordUndo = recordUndo) {
            const id = await useSaveStatusStore().track(window.api.createJobSearchActivity(input))
            recordCreate(
                record,
                (r) => this.deleteActivity(id, r),
                () => this.restoreActivity(id),
            )
            await this.reloadIgnoringFailure()
            return id
        },

        /** No undo, like a form's Save. */
        async updateActivity(input: JobSearchActivityUpdate) {
            await useSaveStatusStore().track(window.api.updateJobSearchActivity(input))
            await this.reloadIgnoringFailure()
        },

        async deleteActivity(id: string, record: RecordUndo = recordUndo): Promise<boolean> {
            const deleted = await useSaveStatusStore().track(window.api.deleteJobSearchActivity(id))
            recordDelete(
                record,
                deleted,
                () => this.restoreActivity(id),
                (r) => this.deleteActivity(id, r),
            )
            await this.reloadIgnoringFailure()
            return deleted
        },

        async restoreActivity(id: string): Promise<boolean> {
            const restored = await useSaveStatusStore().track(
                window.api.restoreJobSearchActivity(id),
            )
            if (restored) await this.loadActivities()
            return restored
        },
    },
    getters: {
        /** The search's activities, newest first, as the Home list shows them. */
        forSearch:
            (state) =>
            (jobSearchId: string | null): JobSearchActivity[] =>
                state.activities
                    .filter((a) => a.jobSearchId === jobSearchId)
                    .sort((a, b) => b.eventDate.getTime() - a.eventDate.getTime()),
    },
})
