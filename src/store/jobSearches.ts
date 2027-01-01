import { defineStore } from 'pinia'
import type { JobSearch, NewJobSearch } from '../models'
import { recordUndo } from '../composables/undo'
import { jobSearchFromDraft, newJobSearchDraft } from '../drafts/jobSearchDraft'
import { activeJobSearchIdOf } from '../shared/jobSearch'
import type { DataChanges } from '../shared/dataChanges'
import { MAX_SINGLE_READS, placeRow, reconcile } from './reconcile'
import { useTabStore } from './tabs'
import { recordDelete } from './undoable'
import { useSaveStatusStore } from './saveStatus'
import { useDeviceSettingsStore } from './deviceSettings'

export const useJobSearchStore = defineStore('jobSearches', {
    state: () => ({
        jobSearches: [] as JobSearch[],
    }),
    getters: {
        jobSearchById(state): Map<string, JobSearch> {
            return new Map(state.jobSearches.map((s) => [s.id, s]))
        },

        activeJobSearchId(state): string | null {
            return activeJobSearchIdOf(useDeviceSettingsStore().settings, state.jobSearches)
        },

        activeJobSearch(): JobSearch | null {
            return this.jobSearches.find((s) => s.id === this.activeJobSearchId) ?? null
        },
    },
    actions: {
        async loadJobSearches() {
            this.jobSearches = reconcile(this.jobSearches, await window.api.getAllJobSearches())
        },

        async applyChanges(changes: DataChanges) {
            const ids = changes.jobSearch ?? []
            if (ids.length > MAX_SINGLE_READS) {
                await this.loadJobSearches()
            } else {
                const searches = await Promise.all(ids.map((id) => window.api.getJobSearch(id)))
                ids.forEach((id, i) => placeRow(this.jobSearches, id, searches[i]))
            }
            if (ids.length) useTabStore().ensureTabLayout()
        },

        /** Each search keeps its own tabs, so the page swaps to the new one's. */
        async setActiveJobSearch(jobSearchId: string): Promise<void> {
            await useDeviceSettingsStore().updateDeviceSettings({ activeJobSearchId: jobSearchId })
            useTabStore().ensureTabLayout()
        },

        async createJobSearch(input: NewJobSearch) {
            const id = await useSaveStatusStore().track(window.api.createJobSearch(input))
            await this.loadJobSearches()
            return id
        },

        /** A default-named search starting today, made current. */
        async startJobSearch() {
            const id = await this.createJobSearch(jobSearchFromDraft(newJobSearchDraft()))
            await this.setActiveJobSearch(id)
            return id
        },

        async updateJobSearch(jobSearch: JobSearch) {
            const updated = await useSaveStatusStore().track(window.api.updateJobSearch(jobSearch))
            const index = this.jobSearches.findIndex((s) => s.id === updated.id)
            if (index !== -1) this.jobSearches[index] = updated
            return updated
        },

        /** Takes its applications with it. Deleting the current search falls back
         *  to the newest open one. */
        async deleteJobSearch(id: string, record = recordUndo): Promise<boolean> {
            const deleted = await useSaveStatusStore().track(window.api.deleteJobSearch(id))
            await this.reloadSearches()
            recordDelete(
                record,
                deleted,
                () => this.restoreJobSearch(id),
                (r) => this.deleteJobSearch(id, r),
            )
            return deleted
        },

        /** Current again if it was when deleted, since the user's pick still names it. */
        async restoreJobSearch(id: string): Promise<boolean> {
            if (!(await useSaveStatusStore().track(window.api.restoreJobSearch(id)))) return false
            await this.reloadSearches()
            return true
        },

        /** Its applications come and go with the push. */
        async reloadSearches() {
            await this.loadJobSearches()
            useTabStore().ensureTabLayout()
        },
    },
})
