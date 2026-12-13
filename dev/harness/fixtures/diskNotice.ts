// The outside-change bar in its conflict and deleted states, over a stand-in
// editor, to check how it stands out in both themes.
import { defineComponent, h } from 'vue'

import DocumentDiskNotice from '../../../src/components/resume/DocumentDiskNotice.vue'

const EDITOR = '---\nkind: resume\nfont-size: 11pt\n---\n\n# Jane Doe\n\nFrontend engineer.'

const tab = (label: string, doc: { path: string; conflict: string | null; missing?: boolean }) =>
    h('div', { class: 'bg-paper border-line w-[720px] rounded border-[1px] border-solid' }, [
        h(
            'div',
            {
                class: 'bg-card text-ink-soft border-line border-0 border-b-[1px] border-solid px-3 py-2 text-sm',
            },
            label,
        ),
        h(DocumentDiskNotice, { doc, comparing: false }),
        h('pre', { class: 'text-ink m-0 px-4 py-3 text-sm' }, EDITOR),
    ])

export default defineComponent(
    () => () =>
        h('div', { class: 'flex flex-col gap-6' }, [
            tab('Resume: changed outside', { path: 'Resume', conflict: 'theirs' }),
            tab('Resume: deleted outside', { path: 'Resume', conflict: null, missing: true }),
        ]),
)
