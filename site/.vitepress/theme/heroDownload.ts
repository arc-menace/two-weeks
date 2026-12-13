// Whether the home page's big Download button is on screen, so the header's small one can step
// aside instead of repeating it.
import { onBeforeUnmount, onMounted, readonly, ref, type Ref } from 'vue'

// True until measured: the home page loads scrolled to the top, with the hero's button in view.
const inView = ref(true)

export const heroDownloadInView = readonly(inView)

export function watchHeroDownload(target: Readonly<Ref<Element | null>>) {
    let observer: IntersectionObserver | undefined
    onMounted(() => {
        const el = target.value
        if (!el) return
        // Under the sticky header counts as out of view, since it's covered there.
        const header = document.querySelector('.site-header')
        const top = header ? header.getBoundingClientRect().height : 0
        observer = new IntersectionObserver(
            ([entry]) => {
                inView.value = entry!.isIntersecting
            },
            { rootMargin: `-${top}px 0px 0px 0px` },
        )
        observer.observe(el)
    })
    onBeforeUnmount(() => {
        observer?.disconnect()
        inView.value = true
    })
}
