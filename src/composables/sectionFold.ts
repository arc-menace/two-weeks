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

    /** The rows held without a scrollbar while their folder moves. */
    const barless: Animation[] = []

    /** An open top folder's scrolling rows, not the ones still fading out. */
    const rowsOf = (section: HTMLElement) =>
        section.querySelector<HTMLElement>('[data-nav-rows]:not(.tw-nav-rows-leave-active)')

    /** Every top folder's height once all the rows have finished moving, and its rows if they all fit by then. */
    function settled(panel: HTMLElement) {
        panel.dataset.navMeasure = 'end'
        const ends = new Map(
            sections().map((el) => {
                const rows = rowsOf(el)
                const fits = !!rows && rows.scrollHeight <= rows.clientHeight
                return [el, { height: el.offsetHeight, fitting: fits ? rows : null }]
            }),
        )
        // Laid out at the start again before transitions come back, or the rows would run from the end.
        panel.dataset.navMeasure = 'start'
        void panel.offsetHeight
        delete panel.dataset.navMeasure
        return ends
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
        for (const held of barless.splice(0)) held.cancel()
        const after = settled(panel)
        for (const [el, { height }] of moving) {
            const end = after.get(el)
            // Partway its box is shorter than its rows, which would flash a scrollbar it doesn't end up with.
            if (end?.fitting)
                barless.push(
                    end.fitting.animate([{ overflowY: 'hidden' }, { overflowY: 'hidden' }], FOLD),
                )
            el.animate(
                [height, end?.height ?? height].map((px) => ({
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
