// The user's configurable lists: the status picker and the pros/cons rules.
import { defineStore } from 'pinia'
import type {
    ApplicationStatusOption,
    NewApplicationStatusOption,
    NewProConRule,
    ProConRule,
    ProConRuleUpdate,
} from '../models'
import { recordUndo } from '../composables/undo'
import { useSaveStatusStore } from './saveStatus'
import { recordDelete } from './undoable'

export const useSettingsStore = defineStore('settings', {
    state: () => ({
        applicationStatusOptions: [] as ApplicationStatusOption[],
        proConRules: [] as ProConRule[],
    }),
    actions: {
        async loadApplicationStatusOptions() {
            this.applicationStatusOptions = await window.api.getAllApplicationStatusOptions()
        },

        /** New options go on the end of the picker (the handler's default), since
         *  appending is the only thing "add" can mean without asking. */
        async createApplicationStatusOption(input: Omit<NewApplicationStatusOption, 'sortOrder'>) {
            const id = await useSaveStatusStore().track(
                window.api.createApplicationStatusOption(input),
            )
            await this.loadApplicationStatusOptions()
            return id
        },

        async updateApplicationStatusOption(option: ApplicationStatusOption) {
            await useSaveStatusStore().track(window.api.updateApplicationStatusOption(option))
            await this.loadApplicationStatusOptions()
        },

        async deleteApplicationStatusOption(id: string, record = recordUndo): Promise<boolean> {
            const deleted = await useSaveStatusStore().track(
                window.api.deleteApplicationStatusOption(id),
            )
            // Recorded before the reload, so a failed read can't lose the undo of a written delete.
            recordDelete(
                record,
                deleted,
                () => this.restoreApplicationStatusOption(id),
                (r) => this.deleteApplicationStatusOption(id, r),
            )
            await this.loadApplicationStatusOptions()
            return deleted
        },

        /** Back at its old sortOrder; see RestoreApplicationStatusOption. */
        async restoreApplicationStatusOption(id: string): Promise<boolean> {
            const restored = await useSaveStatusStore().track(
                window.api.restoreApplicationStatusOption(id),
            )
            if (restored) await this.loadApplicationStatusOptions()
            return restored
        },

        /** Undo brings back the old list and deletes the defaults; redo swaps again. */
        async resetApplicationStatusOptions(record = recordUndo) {
            const { options, replaced: before } = await useSaveStatusStore().track(
                window.api.resetApplicationStatusOptions(),
            )
            this.applicationStatusOptions = options
            const after = options.map((o) => o.id)
            const swap = (restore: string[], remove: string[]) => async () => {
                this.applicationStatusOptions = await useSaveStatusStore().track(
                    window.api.swapApplicationStatusOptions(restore, remove),
                )
                return true
            }
            record({ undo: swap(before, after), redo: swap(after, before) })
        },

        async loadProConRules() {
            this.proConRules = await window.api.getAllProConRules()
        },

        async createProConRule(input: NewProConRule) {
            const id = await useSaveStatusStore().track(window.api.createProConRule(input))
            await this.loadProConRules()
            return id
        },

        async updateProConRule(input: ProConRuleUpdate) {
            const updated = await useSaveStatusStore().track(window.api.updateProConRule(input))
            const index = this.proConRules.findIndex((r) => r.id === updated.id)
            if (index !== -1) this.proConRules[index] = updated
        },

        async deleteProConRule(id: string, record = recordUndo): Promise<boolean> {
            const deleted = await useSaveStatusStore().track(window.api.deleteProConRule(id))
            this.proConRules = this.proConRules.filter((r) => r.id !== id)
            recordDelete(
                record,
                deleted,
                () => this.restoreProConRule(id),
                (r) => this.deleteProConRule(id, r),
            )
            return deleted
        },

        /** Re-reads the list, so it lands back in its place. */
        async restoreProConRule(id: string): Promise<boolean> {
            const restored = await useSaveStatusStore().track(window.api.restoreProConRule(id))
            if (restored) await this.loadProConRules()
            return restored
        },
    },
})
