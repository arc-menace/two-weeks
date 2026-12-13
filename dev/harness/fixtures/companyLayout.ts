// The company page's columns, one scroll box. Drag the box's corner across 800px to switch to tabs; text
// typed in Notes and the spinning lookup should survive the switch.
import { defineComponent, h, ref } from 'vue'

import CompanyDetailsLayout from '../../../src/components/company/CompanyDetailsLayout.vue'
import CompanyProfile from '../../../src/components/company/CompanyProfile.vue'
import { company } from './companyProfile'

export default defineComponent(() => {
    const loading = ref(false)
    return () =>
        h(
            'div',
            {
                class: 'border-line flex h-[700px] w-[860px] min-w-[300px] resize-x flex-col overflow-hidden border border-dashed',
            },
            h(CompanyDetailsLayout, null, {
                header: () => h('h1', { class: 'text-xl font-semibold' }, company.name),
                details: () =>
                    h('div', { class: 'flex max-w-xl flex-col gap-4' }, [
                        h('textarea', {
                            class: 'tw-field bg-card rounded-lg border-[1px] border-solid px-3 py-2 text-sm',
                            rows: 5,
                            placeholder: 'Notes',
                        }),
                        h('div', { class: 'h-[900px] text-ink-faint text-sm' }, 'Tall, to scroll'),
                    ]),
                profile: () =>
                    h(CompanyProfile, {
                        company,
                        loading: loading.value,
                        error: null,
                        onRefresh: () => (loading.value = !loading.value),
                    }),
            }),
        )
})
