// The Settings page in a narrow box, so its title sticks, with a few job searches (one ended). window.api is
// stubbed to resolve empty, so groups that load data show their empty states.
import { defineComponent, getCurrentInstance, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import SettingsPage from '../../../src/pages/SettingsPage.vue'
import type { JobSearch } from '../../../src/models'
import { useJobSearchStore } from '../../../src/store/jobSearches'

const api = new Proxy({}, { get: () => async () => undefined })
;(window as unknown as { api: unknown }).api = api

function search(id: string, name: string, icon: string, start: string, end?: string): JobSearch {
    return {
        id,
        name,
        icon,
        startDate: new Date(start),
        endDate: end ? new Date(end) : null,
    } as JobSearch
}

// The page reads route.hash to scroll to a group.
const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { render: () => null } }],
})

export default defineComponent(() => {
    getCurrentInstance()!.appContext.app.use(router)
    useJobSearchStore().jobSearches = [
        search('a', 'Software Developer', 'laptop-code', '2026-08-07'),
        search('b', 'Marketing', 'gear', '2026-08-03'),
        search('c', 'Lawyer', 'file-signature', '2026-07-29', '2026-08-01'),
    ]
    return () => h('div', { class: 'h-[700px] w-[700px]' }, h(SettingsPage))
})
