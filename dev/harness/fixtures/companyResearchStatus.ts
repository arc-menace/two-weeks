// The company page's profile column with web search off (CO-43), beside the same column with it on.
// window.api is stubbed to resolve empty, so there are no research jobs.
import { defineComponent, getCurrentInstance, h, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import CompanyDetailsLayout from '../../../src/components/company/CompanyDetailsLayout.vue'
import CompanyProfile from '../../../src/components/company/CompanyProfile.vue'
import CompanyResearchStatus from '../../../src/components/company/CompanyResearchStatus.vue'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { buildAiProvider, buildDeviceSettings } from '../../../test/renderer/helpers/models'
import { company } from './companyProfile'

const api = new Proxy(
    {},
    { get: (_, name) => async () => (name === 'getResearchJobs' ? [] : undefined) },
)
;(window as unknown as { api: unknown }).api = api

const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:any(.*)*', component: { render: () => null } }],
})

export default defineComponent(() => {
    getCurrentInstance()!.appContext.app.use(router)
    const device = useDeviceSettingsStore()
    device.settings = buildDeviceSettings({ aiWebSearchEnabled: false })
    device.aiProviders = [buildAiProvider()]
    const on = ref(false)
    const toggle = () => {
        on.value = !on.value
        device.settings!.aiWebSearchEnabled = on.value
    }
    return () =>
        h('div', { class: 'flex flex-col items-start gap-4' }, [
            h('button', { onClick: toggle }, `Web search: ${on.value ? 'on' : 'off'}`),
            h(
                'div',
                { class: 'border-line flex h-[600px] w-[960px] flex-col border border-dashed' },
                h(CompanyDetailsLayout, null, {
                    header: () => h('h1', { class: 'text-xl font-semibold' }, company.name),
                    details: () => h('p', { class: 'text-ink-faint text-sm' }, 'Company form'),
                    profile: () => [
                        h(CompanyResearchStatus, { class: 'mb-6', company }),
                        h(CompanyProfile, { company, loading: false, error: null }),
                    ],
                }),
            ),
        ])
})
