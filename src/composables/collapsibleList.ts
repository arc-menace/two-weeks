// A page's list beside what it opens (Applications, Documents), collapsible to a rail. In a narrow window
// only one of the two fits, so there it collapses by itself; why: docs/renderer.md (sc-783).
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { prefersReducedMotion } from './reducedMotion'

/** Which way the list's edge is moving. */
export type ListSlide = 'shut' | 'open'

type ElementRef = Readonly<Ref<HTMLElement | null>>

/** The least width a pane beside the list is still usable at: an editor beside a PDF then fits in about half a
 *  laptop screen. */
export const MIN_CONTENT_WIDTH = 360

/** `ApplicationSummaryCard` shrinks its cards to the same clock. The sidebar's easing: Tailwind's `ease-in-out`, which isn't CSS's. */
export const SLIDE: KeyframeAnimationOptions = {
    duration: 200,
    easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
}

export function useCollapsibleList(options: {
    /** Holds the two side by side. */
    row: ElementRef
    /** The list's column, whose width slides. */
    list: ElementRef
    /** What the rail replaces or hides. */
    contents: ElementRef
    /** The row width under which the list with its contents shown leaves the content too little. */
    narrowBelow: () => number
    /** The user's saved choice, for a window with room for both. */
    collapsedWhenWide: Ref<boolean>
    /** False with nothing open, when there is nothing to make room for. */
    canCollapse: () => boolean
    /** Called as the rail replaces the contents with focus in them; what it returns puts focus on the rail. */
    keepFocus: (focused: Element) => () => void
}) {
    const width = ref(0)
    const narrow = computed(() => width.value < options.narrowBelow())
    /** Not saved, and over once something is picked. */
    const openWhenNarrow = ref(false)

    function measure() {
        const was = narrow.value
        width.value = options.row.value?.clientWidth ?? 0
        if (narrow.value === was) return
        // A resize swaps at once, since the window is already moving under the pointer.
        openWhenNarrow.value = false
        endSlide()
    }
    const observer = new ResizeObserver(measure)
    onMounted(() => {
        // Now too, so a narrow window's first paint is already collapsed.
        measure()
        if (options.row.value) observer.observe(options.row.value)
    })
    onBeforeUnmount(() => {
        observer.disconnect()
        endSlide()
    })

    const canCollapse = computed(options.canCollapse)
    const collapsed = computed(
        () =>
            canCollapse.value &&
            (narrow.value ? !openWhenNarrow.value : options.collapsedWhenWide.value),
    )
    const listOnly = computed(() => narrow.value && !collapsed.value)

    // --- The slide ------------------------------------------------------------------

    let animation: Animation | null = null
    /** Tells a slide that was ended or replaced while it waited for the render. */
    let slides = 0
    /** The contents stay until the slide is over, so they are covered up rather than swapped at once. */
    const holding = ref(false)
    /** The contents' width for the whole slide, so their text doesn't rewrap on every frame. */
    const slideWidth = ref<number | null>(null)
    const railed = computed(() => collapsed.value && !holding.value)

    function endSlide() {
        slides++
        animation?.cancel()
        animation = null
        holding.value = false
        slideWidth.value = null
    }

    async function slideTo(change: () => void) {
        const el = options.list.value
        // jsdom has no animate.
        if (typeof el?.animate !== 'function' || prefersReducedMotion()) return change()
        const from = el.offsetWidth
        const widest = Math.max(from, slideWidth.value ?? 0)
        const hadPage = listOnly.value
        endSlide()
        const own = slides
        change()
        // Its edge stays where it is.
        if (hadPage && listOnly.value) return
        holding.value = true
        await nextTick()
        if (own !== slides) return
        const to = el.offsetWidth
        slideWidth.value = Math.max(widest, to)
        animation = el.animate(
            [from, to].map((px) => ({ width: `${px}px`, flex: 'none' })),
            SLIDE,
        )
        animation.onfinish = endSlide
    }

    /** `alongside` changes what the list shows in the same slide, which may also change `narrowBelow`. */
    function setCollapsed(next: boolean, alongside?: () => void) {
        void slideTo(() => {
            alongside?.()
            // With nothing open there is nothing to go back to.
            openWhenNarrow.value = narrow.value && canCollapse.value && !next
            if (!narrow.value) options.collapsedWhenWide.value = next
        })
    }

    // Before the render, while the focused element is still there to ask about.
    watch(railed, (now) => {
        const focused = document.activeElement
        if (!now || !focused || !options.contents.value?.contains(focused)) return
        void nextTick(options.keepFocus(focused))
    })

    return {
        /** The row's measured width. */
        width,
        canCollapse,
        collapsed,
        /** The list has the page to itself. */
        listOnly,
        /** The contents have given way to the rail: `collapsed`, once its slide is over. */
        railed,
        /** Set while sliding, for the list's contents. */
        slideWidth,
        slide: computed<ListSlide | undefined>(() =>
            slideWidth.value === null ? undefined : collapsed.value ? 'shut' : 'open',
        ),
        setCollapsed,
        toggle: () => setCollapsed(!collapsed.value),
        /** Something was picked in the list, so a narrow window goes back to showing it. */
        showContent: () => {
            if (openWhenNarrow.value) void slideTo(() => (openWhenNarrow.value = false))
        },
    }
}
