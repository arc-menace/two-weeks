import { defineStore } from 'pinia'
import type { CompanyResearchSave, ResearchJob } from '../shared/companyResearch'
import { useCompanyStore } from './companies'
import { useDeviceSettingsStore } from './deviceSettings'

let listening = false

/** AI research on companies (sc-82). The queue runs in main; this mirrors its job list. */
export const useResearchStore = defineStore('research', {
    state: () => ({
        jobs: [] as ResearchJob[],
    }),
    getters: {
        /** AI on with a provider that can search the web, whether or not web search is allowed. */
        supported(): boolean {
            const deviceStore = useDeviceSettingsStore()
            const provider = deviceStore.aiProvider
            return deviceStore.aiEnabled && !!provider?.installed && provider.capabilities.webTools
        },
        /** Research can run: supported, and web search allowed. */
        available(): boolean {
            return this.supported && useDeviceSettingsStore().webSearchEnabled
        },
        jobFor(state) {
            return (companyId: string) => state.jobs.find((j) => j.companyId === companyId) ?? null
        },
    },
    actions: {
        /** Subscribes once and reads the current list. Safe to call from every view that shows it. */
        async watchJobs() {
            const deviceStore = useDeviceSettingsStore()
            if (!deviceStore.aiProviders.length) void deviceStore.loadAiProviders()
            if (listening) return
            listening = true
            window.api.onResearchJobsChanged((jobs) => (this.jobs = jobs))
            this.jobs = await window.api.getResearchJobs()
        },

        research(companyIds: string[]) {
            return window.api.researchCompanies(companyIds)
        },

        remove(jobId: string) {
            return window.api.removeResearchJob(jobId)
        },

        async save(companyId: string, save: CompanyResearchSave) {
            useCompanyStore().replaceCompany(await window.api.saveCompanyResearch(companyId, save))
        },
    },
})
