// Opening and closing in the Documents panel. Rows under a folder grow by CSS (NavigatorReveal), and the
// top folders around them follow. A top folder itself can't: they share the panel's height, so where one
// ends up depends on the others, and only measuring the finished layout tells. docs/renderer.md.
import { nextTick, ref, type Ref } from 'vue'

import { prefersReducedMotion } from './reducedMotion'

/** The clock of `.tw-reveal`, which moves the rows inside. */
const FOLD: KeyframeAnimationOptions = { duration: 200, easing: 'ease' }

export function useSectionFold(root: Readonly<Ref<HTMLElement | null>>) {
    /** True for the render that opens or closes something, so nothing else that shows or hides rows moves. */
    const folding = ref(false)

    const sections = () => [
        ...(root.value?.querySelectorAll<HTMLElement>('[data-nav-section]') ?? []),
    ]

    /** Every top folder's height once all the rows have finished moving. */
    function settledHeights(panel: HTMLElement) {
        panel.dataset.navMeasure = 'end'
        const heights = new Map(sections().map((el) => [el, el.offsetHeight]))
        // Laid out at the start again before transitions come back, or the rows would run from the end.
        panel.dataset.navMeasure = 'start'
        void panel.offsetHeight
        delete panel.dataset.navMeasure
        return heights
    }

    /** Runs `change`, which opens or closes folders, and moves what it changes. */
    async function fold(change: () => void) {
        const before = new Map(
            sections().map((el) => [el, { height: el.offsetHeight, was: el.dataset.navSection }]),
        )
        folding.value = true
        change()
        await nextTick()
        folding.value = false

        const panel = root.value
        // jsdom has no animate.
        if (!panel || typeof panel.animate !== 'function' || prefersReducedMotion()) return
        const moving = [...before].filter(
            ([el, { was }]) =>
                el.isConnected && (was !== el.dataset.navSection || el.getAnimations().length > 0),
        )
        if (!moving.length) return
        for (const [el] of moving) for (const running of el.getAnimations()) running.cancel()
        const after = settledHeights(panel)
        for (const [el, { height }] of moving) {
            el.animate(
                [height, after.get(el) ?? height].map((px) => ({
                    height: `${px}px`,
                    minHeight: '0',
                    flex: 'none',
                    // The rows' scrollbar sits outside its edge.
                    overflowX: 'visible',
                    overflowY: 'clip',
                })),
                FOLD,
            )
        }
    }

    return { folding, fold }
}
