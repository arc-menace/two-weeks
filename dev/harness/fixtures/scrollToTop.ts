// The applications column's scroll box, long enough to show the scroll-to-top button.
import { defineComponent, h, ref } from 'vue'

import ScrollToTopButton from '../../../src/components/ui/ScrollToTopButton.vue'
import SummaryCards from './summaryCard'

export default defineComponent(() => {
    const list = ref<HTMLElement | null>(null)
    return () =>
        h('div', { class: 'relative flex h-[600px] w-[400px] flex-col' }, [
            h(
                'div',
                {
                    ref: list,
                    class: 'flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-3',
                },
                [h(SummaryCards), h(SummaryCards), h(SummaryCards)],
            ),
            h(ScrollToTopButton, {
                target: list.value,
                class: 'absolute top-2 left-1/2 -translate-x-1/2',
            }),
        ])
})
