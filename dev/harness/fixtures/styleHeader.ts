// The Style tab's header at a few widths, on the Form view with its reset, to check it wraps rather than overlaps.
import { defineComponent, h } from 'vue'

import StyleHeader from '../../../src/components/resume/StyleHeader.vue'

const WIDTHS = [300, 420, 560, 900]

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
                        h(StyleHeader, {
                            dirty: false,
                            mode: 'form',
                            resettable: true,
                            canReset: true,
                        }),
                    ],
                ),
            ),
        ),
)
