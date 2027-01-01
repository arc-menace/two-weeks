// "Show all" and "Show fewer" on a list that shows its first few: the box eases between its two heights
// while the rest fade. Measured from script, as in a grid the rest can share a row with the first few.
import { nextTick, ref, type Ref } from 'vue'

import { prefersReducedMotion } from './reducedMotion'

const TIMING: KeyframeAnimationOptions = { duration: 200, easing: 'ease' }

/** `box` holds one element per item, and nothing else. */
export function useListExpand(box: Readonly<Ref<HTMLElement | null>>, limit: number) {
    /** What the button says. */
    const expanded = ref(false)
    /** Whether the rest are drawn, which outlasts `expanded` until they have faded. */
    const drawn = ref(false)

    let running: Animation[] = []

    const rest = () => [...(box.value?.children ?? [])].slice(limit) as HTMLElement[]

    /** The box's height with only the first few in it. */
    function shortHeight(el: HTMLElement) {
        const hidden = rest().map((item) => ({ item, display: item.style.display }))
        for (const { item } of hidden) item.style.display = 'none'
        const height = el.offsetHeight
        for (const { item, display } of hidden) item.style.display = display
        return height
    }

    async function toggle() {
        const el = box.value
        const open = !expanded.value
        expanded.value = open
        // jsdom has no animate.
        if (!el || typeof el.animate !== 'function') {
            drawn.value = open
            return
        }

        // Read before anything stops, so a click mid-way turns back from where it is.
        const from = el.offsetHeight
        const first = rest()[0]
        const opacity = first ? getComputedStyle(first).opacity : '0'
        for (const animation of running) animation.cancel()
        running = []
        if (open) {
            drawn.value = true
            await nextTick()
        }

        const to = open ? el.offsetHeight : shortHeight(el)
        const fades = rest().map((item) =>
            item.animate({ opacity: [opacity, open ? '1' : '0'] }, { ...TIMING, fill: 'forwards' }),
        )
        running = [...fades]
        if (!prefersReducedMotion()) {
            // The list layout clips itself, to its rounded corners. Cards leave room for their shadows.
            const clip =
                getComputedStyle(el).overflowY === 'visible'
                    ? { overflow: 'clip', overflowClipMargin: '8px' }
                    : {}
            running.push(
                el.animate(
                    [from, to].map((px) => ({ height: `${px}px`, ...clip })),
                    { ...TIMING, fill: 'forwards' },
                ),
            )
        }

        const mine = running
        // Rejects when a later click cancels it, which then settles things itself.
        const done = await Promise.all(mine.map((a) => a.finished)).catch(() => null)
        if (!done || mine !== running) return
        drawn.value = open
        await nextTick()
        // Held at the end until the rest are gone, or they would flash back for a frame.
        for (const animation of mine) animation.cancel()
        if (mine === running) running = []
    }

    return { expanded, drawn, toggle }
}
