// The first load and the reloads after an outside write, across every store.
import { defineStore } from 'pinia'
import { isEmptyChanges, mergeChanges, type DataChanges } from '../shared/dataChanges'
import { useApplicationStore } from './applications'
import { useCompanyStore } from './companies'
import { useJobSearchStore } from './jobSearches'
import { useJobSearchActivityStore } from './jobSearchActivities'
import { fetchJournal, useJournalStore } from './journal'
import { useNavigatorFolderStore } from './navigatorFolders'
import { reconcile } from './reconcile'
import { useSettingsStore } from './settings'
import { useTabStore } from './tabs'
import { useUserStore } from './user'
import { useDeviceSettingsStore } from './deviceSettings'

const noChanges = (): DataChanges => ({})

let applying: Promise<void> = Promise.resolve()
let queued: DataChanges | null = null

/** Each store re-reads what it holds of the change. Folder changes are the
 *  resume page's: views that read the index read it as they open. */
async function applyNow(changes: DataChanges) {
    const loads: Promise<unknown>[] = [
        useJobSearchStore().applyChanges(changes),
        useCompanyStore().applyChanges(changes),
        useApplicationStore().applyChanges(changes),
        useJournalStore().applyChanges(changes),
        useNavigatorFolderStore().applyChanges(changes),
        useJobSearchActivityStore().applyChanges(changes),
    ]
    const userStore = useUserStore()
    const deviceStore = useDeviceSettingsStore()
    const settings = useSettingsStore()
    if (changes.user?.length) loads.push(window.api.getUser().then((u) => userStore.takeUser(u)))
    if (changes.deviceSettings?.length)
        loads.push(window.api.getDeviceSettings().then((d) => deviceStore.takeDeviceSettings(d)))
    if (changes.applicationStatusOption?.length)
        loads.push(
            window.api.getAllApplicationStatusOptions().then((options) => {
                settings.applicationStatusOptions = reconcile(
                    settings.applicationStatusOptions,
                    options,
                )
            }),
        )
    if (changes.proConRule?.length)
        loads.push(
            window.api.getAllProConRules().then((rules) => {
                settings.proConRules = reconcile(settings.proConRules, rules)
            }),
        )
    await Promise.all(loads)
}

export const useAppStore = defineStore('app', {
    state: () => ({
        initialized: false,
        /** Pushes that arrived before the first load landed: it may have read
         *  before them, and would overwrite a re-read that finished first. */
        heldChanges: noChanges(),
    }),
    actions: {
        /** Holds pushes as before the first load, once a re-read already running lands, so
         *  none can write real rows over what the stores show instead (the tour's example). */
        async holdChanges() {
            this.initialized = false
            await applying.catch(() => undefined)
        },

        /** Applies what was held; for when the stores hold the database's rows again. */
        resumeChanges() {
            this.initialized = true
            const held = this.heldChanges
            this.heldChanges = noChanges()
            if (!isEmptyChanges(held))
                this.applyChanges(held).catch((err: unknown) => {
                    console.error('[renderer] refresh after a change failed:', err)
                })
        },

        /** Reads everything again, then applies what was held meanwhile. */
        async reload() {
            this.initialized = false
            await this.initStore()
        },

        async initStore() {
            if (this.initialized) return

            // Fetched together and assigned only once all succeed, so a failed
            // load leaves the stores as they were rather than half filled.
            const [
                user,
                deviceSettings,
                jobSearches,
                companies,
                companyLocations,
                trackers,
                statusOptions,
                proConRules,
                journal,
                navigatorFolders,
                jobSearchActivities,
            ] = await Promise.all([
                window.api.getUser(),
                window.api.getDeviceSettings(),
                window.api.getAllJobSearches(),
                window.api.getAllCompanies(),
                window.api.getAllCompanyLocations(),
                window.api.getAllApplicationTrackers(),
                window.api.getAllApplicationStatusOptions(),
                window.api.getAllProConRules(),
                fetchJournal(),
                window.api.getAllNavigatorFolders(),
                window.api.getAllJobSearchActivities(),
            ])
            useUserStore().user = user
            useDeviceSettingsStore().settings = deviceSettings
            useJobSearchStore().jobSearches = jobSearches
            const companyStore = useCompanyStore()
            companyStore.companies = companies
            companyStore.locations = companyLocations
            useApplicationStore().setApplicationTrackers(trackers)
            useSettingsStore().$patch({ applicationStatusOptions: statusOptions, proConRules })
            useJournalStore().$patch(journal)
            useNavigatorFolderStore().folders = navigatorFolders
            useJobSearchActivityStore().activities = jobSearchActivities
            useTabStore().loadTabLayouts()

            this.resumeChanges()

            // Not awaited: the list renders on monograms and each logo swaps in
            // as it arrives. Awaiting would hold the first paint behind a series
            // of network requests.
            void companyStore.resolveStaleCompanyLogos()
            void companyStore.resolveStaleCompanyProfiles()

            // Not awaited either (it runs each provider's CLI), but started now so pages that
            // show or hide AI controls, like the Companies page's Research tab, have the answer
            // by the time they first render rather than popping them in after.
            const deviceStore = useDeviceSettingsStore()
            if (deviceStore.aiEnabled && !deviceStore.aiProviders.length)
                deviceStore.loadAiProviders().catch((err: unknown) => {
                    console.error('[renderer] checking AI providers failed:', err)
                })
        },

        /** Re-reads what a `data:changed` push names, one push at a time so a
         *  slow read can't land over a newer one. Pushes that arrive meanwhile run
         *  together next. */
        applyChanges(changes: DataChanges): Promise<void> {
            if (!this.initialized) {
                mergeChanges(this.heldChanges, changes)
                return Promise.resolve()
            }
            if (queued) {
                mergeChanges(queued, changes)
                return applying
            }
            queued = mergeChanges({}, changes)
            applying = applying
                .catch(() => undefined)
                .then(() => {
                    const next = queued!
                    queued = null
                    return applyNow(next)
                })
            return applying
        },
    },
})
