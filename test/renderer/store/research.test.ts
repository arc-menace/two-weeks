// The company research store (sc-312): when research is offered, the one subscription to main's job
// list, and the plain copy a save sends over IPC.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
    CompanyResearchSave,
    ResearchJob,
    ResearchJobOutcome,
} from '../../../src/shared/companyResearch'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildAiProvider, buildCompany, buildDeviceSettings } from '../helpers/models'

// The store subscribes once per module load, so each test loads fresh copies of the stores, and of
// pinia with them so the fresh stores see the active instance.
let stores: {
    research: typeof import('../../../src/store/research')
    deviceSettings: typeof import('../../../src/store/deviceSettings')
    companies: typeof import('../../../src/store/companies')
}
let api: FakeApi

beforeEach(async () => {
    vi.resetModules()
    localStorage.clear()
    const { createPinia, setActivePinia } = await import('pinia')
    setActivePinia(createPinia())
    stores = {
        research: await import('../../../src/store/research'),
        deviceSettings: await import('../../../src/store/deviceSettings'),
        companies: await import('../../../src/store/companies'),
    }
    api = fakeApi()
    api.listAiProviders.mockResolvedValue([buildAiProvider()])
    api.getResearchJobs.mockResolvedValue([])
})

function job(outcome: ResearchJobOutcome = { state: 'queued' }): ResearchJob {
    return {
        id: 'job-1',
        companyId: 'company-1',
        companyName: 'Initech',
        model: null,
        effort: null,
        usage: null,
        ...outcome,
    }
}

describe('available', () => {
    function availableWith(
        aiFeaturesEnabled: boolean,
        provider: ReturnType<typeof buildAiProvider>,
    ) {
        const device = stores.deviceSettings.useDeviceSettingsStore()
        device.settings = buildDeviceSettings({ aiFeaturesEnabled, aiProvider: provider.id })
        device.aiProviders = [provider]
        return stores.research.useResearchStore().available
    }

    it('is on with AI on and an installed provider that can search the web', () => {
        expect(availableWith(true, buildAiProvider())).toBe(true)
    })

    it('is off with AI turned off', () => {
        expect(availableWith(false, buildAiProvider())).toBe(false)
    })

    it('is off with web search turned off', () => {
        availableWith(true, buildAiProvider())
        stores.deviceSettings.useDeviceSettingsStore().settings!.aiWebSearchEnabled = false
        const research = stores.research.useResearchStore()
        expect(research.available).toBe(false)
        expect(research.supported).toBe(true)
    })

    it('is off when the provider is not installed', () => {
        expect(availableWith(true, buildAiProvider({ installed: false }))).toBe(false)
    })

    it('is off when the provider has no web tools', () => {
        const provider = buildAiProvider()
        provider.capabilities = { ...provider.capabilities, webTools: false }
        expect(availableWith(true, provider)).toBe(false)
    })

    it('is off before the providers have loaded', () => {
        stores.deviceSettings.useDeviceSettingsStore().settings = buildDeviceSettings({
            aiFeaturesEnabled: true,
        })
        expect(stores.research.useResearchStore().available).toBe(false)
    })
})

describe('watchJobs', () => {
    it('reads the current list', async () => {
        api.getResearchJobs.mockResolvedValue([job()])
        const research = stores.research.useResearchStore()
        await research.watchJobs()
        expect(research.jobs).toEqual([job()])
    })

    it('follows the list main pushes', async () => {
        const research = stores.research.useResearchStore()
        await research.watchJobs()
        api.emit('onResearchJobsChanged', [job({ state: 'running' })])
        expect(research.jobFor('company-1')?.state).toBe('running')
        expect(research.jobFor('other')).toBeNull()
    })

    it('subscribes and reads only once however many views call it', async () => {
        const research = stores.research.useResearchStore()
        await research.watchJobs()
        await research.watchJobs()
        await research.watchJobs()
        expect(api.onResearchJobsChanged).toHaveBeenCalledOnce()
        expect(api.getResearchJobs).toHaveBeenCalledOnce()
    })

    it('loads the AI providers when none are loaded yet', async () => {
        await stores.research.useResearchStore().watchJobs()
        expect(api.listAiProviders).toHaveBeenCalledOnce()
    })

    it('leaves loaded providers alone', async () => {
        stores.deviceSettings.useDeviceSettingsStore().aiProviders = [buildAiProvider()]
        await stores.research.useResearchStore().watchJobs()
        expect(api.listAiProviders).not.toHaveBeenCalled()
    })
})

describe('save', () => {
    const save: CompanyResearchSave = {
        fields: [],
        facts: [
            { label: 'Founded', value: '1999', source: { title: 'About', url: 'https://a.test' } },
        ],
        notes: 'Moved offices in 2024.',
    }

    it('sends the proposal for the company', async () => {
        api.saveCompanyResearch.mockResolvedValue(buildCompany({ id: 'company-1' }))
        await stores.research.useResearchStore().save('company-1', save)
        expect(api.saveCompanyResearch).toHaveBeenCalledExactlyOnceWith('company-1', save)
    })

    it('swaps the saved company into the list', async () => {
        const companies = stores.companies.useCompanyStore()
        companies.companies = [buildCompany({ id: 'company-1', name: 'Old' })]
        api.saveCompanyResearch.mockResolvedValue(buildCompany({ id: 'company-1', name: 'New' }))
        await stores.research.useResearchStore().save('company-1', save)
        expect(companies.companies.map((c) => c.name)).toEqual(['New'])
    })
})

describe('research and remove', () => {
    it('hands the companies to research to main', async () => {
        await stores.research.useResearchStore().research(['a', 'b'])
        expect(api.researchCompanies).toHaveBeenCalledWith(['a', 'b'])
    })

    it('hands the job to remove to main', async () => {
        await stores.research.useResearchStore().remove('job-1')
        expect(api.removeResearchJob).toHaveBeenCalledWith('job-1')
    })
})
