// The bar over the AI's proposed edits in each of its states, at pane widths from the
// 360px minimum up, to check how it wraps. Add &lang=de for the longest labels.
import { defineComponent, h, ref } from 'vue'

import ProposalBar from '../../../src/components/resume/ProposalBar.vue'

const WIDTHS = [360, 460, 560, 720, 960]
const STATES = [
    { stale: false, editing: false, busy: false },
    { stale: false, editing: true, busy: false },
    { stale: true, editing: false, busy: false },
    { stale: false, editing: false, busy: true },
    { stale: false, editing: false, busy: false, forStyle: true },
]

export default defineComponent(() => {
    const sideBySide = ref(false)
    return () =>
        h(
            'div',
            { class: 'flex flex-col gap-6' },
            WIDTHS.map((width) =>
                h('div', { class: 'flex flex-col gap-2', style: { width: `${width}px` } }, [
                    h('div', { class: 'text-ink-soft text-sm' }, `${width}px`),
                    ...STATES.map((state) =>
                        h(ProposalBar, {
                            ...state,
                            sideBySide: sideBySide.value,
                            'onUpdate:sideBySide': (on: boolean) => (sideBySide.value = on),
                        }),
                    ),
                ]),
            ),
        )
})
