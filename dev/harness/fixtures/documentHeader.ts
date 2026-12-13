// The markdown tab's header at a few widths, around where "Text options" folds the toolbar.
import { defineComponent, h } from 'vue'

import DocumentHeader from '../../../src/components/resume/DocumentHeader.vue'

const WIDTHS = [420, 600, 700, 1000]

export default defineComponent(
    () => () =>
        h(
            'div',
            { class: 'flex flex-col gap-4 p-4' },
            WIDTHS.map((width) =>
                h(
                    'div',
                    {
                        class: 'border-line border-[1px] border-solid',
                        style: { width: `${width}px` },
                    },
                    [
                        h(DocumentHeader, {
                            readKind: () => 'resume' as const,
                            hasDetails: true,
                            hasListing: true,
                            chatOpen: false,
                        }),
                    ],
                ),
            ),
        ),
)
