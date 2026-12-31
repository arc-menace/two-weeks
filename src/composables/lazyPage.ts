// Route components that mount the moment a link is clicked. A plain `() => import()`
// route makes vue-router hold the old page until the chunk has downloaded and run,
// which is the pause on a page's first visit.
import {
    defineComponent,
    h,
    nextTick,
    onMounted,
    onUnmounted,
    ref,
    shallowRef,
    Transition,
    type Component,
} from 'vue'
import { fadePageIn } from './pageFade'
import { recordRenderTime, rendersFast, revealHold } from './skeletonReveal'

type Loader = () => Promise<{ default: Component }>

export interface LazyPage {
    component: Component
    /** Loads the chunk without showing the page. */
    prefetch: () => Promise<void>
}

/** Resolves after the browser has painted the current frame. */
function afterPaint() {
    return new Promise<void>((resolve) => {
        // A hidden window fires no frames, so waiting on one would hold the page back.
        if (document.hidden) return resolve()
        requestAnimationFrame(() => setTimeout(resolve))
        document.addEventListener('visibilitychange', () => resolve(), { once: true })
    })
}

/** `name` keys the page's stored render time. `failed` stands in when the chunk can't be loaded;
 *  its `retry` event loads it again. */
export function lazyPage(
    name: string,
    load: Loader,
    skeleton: Component,
    failed: Component,
): LazyPage {
    let loading: Promise<Component> | null = null
    let page: Component | null = null
    // The first render of a page is its slow one (fresh code, every card or section built), so only
    // then can it need a skeleton; later visits mount directly.
    let rendered = false

    const get = () =>
        (loading ??= load().then(
            (m) => (page = m.default),
            (err: unknown) => {
                // Cleared so a retry or the next visit can load again.
                loading = null
                throw err
            },
        ))

    /** Times a first render through its paint; a hidden window paints nothing, so it says nothing. */
    const measure = async (start: number) => {
        await afterPaint()
        if (!document.hidden) recordRenderTime(name, performance.now() - start)
    }

    const component = defineComponent({
        name: 'LazyPage',
        setup() {
            // A page that last rendered faster than a skeleton could show mounts at once.
            const direct = page && (rendered || rendersFast(name)) ? page : null
            const current = shallowRef<Component | null>(null)
            const covered = ref(true)
            const fadeOut = ref(false)
            const error = ref(false)
            const root = shallowRef<Element | null>(null)
            let mounted = true
            onUnmounted(() => (mounted = false))
            if (direct && !rendered) {
                rendered = true
                const start = performance.now()
                onMounted(() => void measure(start))
            }
            const show = () => {
                error.value = false
                covered.value = true
                // The skeleton gets a painted frame first, so its reveal is running before the
                // page's render holds the thread.
                Promise.all([get(), afterPaint()]).then(
                    async ([loaded]) => {
                        // A visit that left first never drew the page, so its slow render is still to come.
                        if (!mounted) return
                        const first = !rendered
                        rendered = true
                        const start = performance.now()
                        current.value = loaded
                        if (first) void measure(start)
                        // Rendered, not yet painted: a skeleton still unseen goes before the page
                        // paints, or its reveal could land on the page already showing.
                        await nextTick()
                        if (!mounted) return
                        const hold = revealHold()
                        fadeOut.value = hold > 0
                        if (hold) setTimeout(() => (covered.value = false), hold)
                        else {
                            covered.value = false
                            // Nothing was on screen until now, so the page arrives as any other does.
                            fadePageIn(root.value)
                        }
                    },
                    (err: unknown) => {
                        console.error('[renderer] page failed to load:', err)
                        // The route has already switched, so only this view can say so.
                        error.value = true
                    },
                )
            }
            if (!direct) show()
            return () => {
                if (direct) return h(direct)
                if (error.value) return h(failed, { onRetry: show })
                // The skeleton covers the page while it renders and until it has been seen long
                // enough, then fades out over it.
                return h('div', { ref: root, class: 'relative h-full min-h-0 w-full' }, [
                    current.value &&
                        // Undefined, not false: Vue would write inert="false", which is still inert.
                        h(
                            'div',
                            { class: 'h-full min-h-0 w-full', inert: covered.value || undefined },
                            [h(current.value)],
                        ),
                    h(
                        Transition,
                        {
                            // Only a seen skeleton fades out: an unseen one kept for the fade
                            // could reach its reveal and show over the page.
                            css: fadeOut.value,
                            leaveActiveClass: 'pointer-events-none transition-opacity duration-150',
                            leaveToClass: 'opacity-0',
                        },
                        () =>
                            covered.value
                                ? h(
                                      'div',
                                      { class: 'absolute inset-0 z-10', 'data-page-cover': '' },
                                      [h(skeleton)],
                                  )
                                : null,
                    ),
                ])
            }
        },
    })

    return { component, prefetch: () => get().then(() => undefined) }
}

/** Loads each page's chunk in turn while the window is idle, so a first visit
 *  doesn't wait on the download. One at a time so typing stays responsive. */
export function prefetchWhenIdle(pages: LazyPage[]) {
    const queue = [...pages]
    const next = () => {
        const page = queue.shift()
        if (!page) return
        requestIdleCallback(() => {
            page.prefetch()
                .catch(() => undefined) // The visit retries and reports it.
                .finally(next)
        })
    }
    next()
}
