// A one-pane tab area with more tabs than fit, to check the strip against the card's edges.
import { defineComponent, h, reactive } from 'vue'

import TabArea from '../../../src/components/ui/TabArea.vue'
import type { TabActions } from '../../../src/components/ui/tabActions'
import type { TabLayout } from '../../../src/composables/tabLayout'

// `&tabs=2` for a strip with room to spare.
const COUNT = Number(new URLSearchParams(location.search).get('tabs') ?? 8)
const TABS = Array.from({ length: COUNT }, (_, i) => `tab-${i}`)

export default defineComponent(() => {
    const layout = reactive<TabLayout>({
        panes: [[TABS]],
        recent: [TABS[TABS.length - 1], ...TABS.slice(0, -1)],
        preview: null,
    })
    const noop = () => undefined
    const actions: TabActions = {
        focus: (id) => {
            layout.recent = [id, ...layout.recent.filter((r) => r !== id)]
        },
        close: noop,
        closeMany: noop,
        pin: noop,
        unpin: noop,
        move: noop,
        moveGroup: noop,
        createGroup: noop,
        unsplit: noop,
        splitRight: noop,
    }
    return () =>
        h('div', { class: 'bg-page h-[300px] w-[520px] p-6' }, [
            h(
                TabArea,
                {
                    layout,
                    actions,
                    dirtyIds: new Set<string>(),
                    title: (id: string) => `Senior Engineer ${id}`,
                },
                { body: () => h('div', { class: 'h-full p-4 text-sm' }, 'Body') },
            ),
        ])
})
