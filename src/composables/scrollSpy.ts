import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { smoothScrollBehavior } from './reducedMotion'

/** How far down the scroll box a section's top must reach to count as current. */
const READ_LINE = 140

/**
 * Tracks which of `ids` (element ids inside `scroller`) is being read, and
 * jumps to one, stopping its `scroll-margin-top` short. Near the bottom the read line slides down to the box's bottom
 * edge, so short sections at the end of the page still become current.
 */
export function useScrollSpy(scroller: Ref<HTMLElement | null>, ids: Ref<readonly string[]>) {
    const active = ref(ids.value[0] ?? '')
    // Set by a jump, so the smooth scroll passing other sections doesn't move
    // the highlight, and a target that can't reach the top keeps it.
    let held = false
    let release: ReturnType<typeof setTimeout> | undefined

    function update() {
        const box = scroller.value
        if (!box || held) return
        const top = box.getBoundingClientRect().top
        const left = box.scrollHeight - box.clientHeight - box.scrollTop
        const slide = Math.max(0, 1 - left / box.clientHeight)
        const line = top + READ_LINE + (box.clientHeight - READ_LINE) * slide
        let current = ids.value[0] ?? ''
        for (const id of ids.value) {
            const el = document.getElementById(id)
            if (el && el.getBoundingClientRect().top <= line) current = id
        }
        active.value = current
    }

    function unhold() {
        held = false
        clearTimeout(release)
    }

    function jumpTo(id: string, smooth: boolean) {
        const box = scroller.value
        const el = document.getElementById(id)
        if (!box || !el) return
        active.value = id
        held = true
        clearTimeout(release)
        // scrollend never fires when there is nowhere to scroll.
        release = setTimeout(unhold, 1000)
        box.scrollTo({
            top:
                el.getBoundingClientRect().top -
                box.getBoundingClientRect().top +
                box.scrollTop -
                (parseFloat(getComputedStyle(el).scrollMarginTop) || 0),
            behavior: smooth ? smoothScrollBehavior() : 'instant',
        })
        el.querySelector<HTMLElement>('[tabindex="-1"]')?.focus({ preventScroll: true })
    }

    const resizeObserver = new ResizeObserver(update)
    onMounted(() => {
        const box = scroller.value
        if (!box) return
        box.addEventListener('scroll', update, { passive: true })
        // A finished jump, or the user taking over the scroll, ends its hold.
        box.addEventListener('scrollend', unhold)
        box.addEventListener('wheel', unhold, { passive: true })
        box.addEventListener('pointerdown', unhold)
        box.addEventListener('keydown', unhold)
        resizeObserver.observe(box)
        if (box.firstElementChild) resizeObserver.observe(box.firstElementChild)
        update()
    })
    onBeforeUnmount(() => {
        clearTimeout(release)
        resizeObserver.disconnect()
        const box = scroller.value
        if (!box) return
        box.removeEventListener('scroll', update)
        box.removeEventListener('scrollend', unhold)
        box.removeEventListener('wheel', unhold)
        box.removeEventListener('pointerdown', unhold)
        box.removeEventListener('keydown', unhold)
    })

    return { active, jumpTo }
}
