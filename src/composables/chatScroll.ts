// A chat's message list follows new text only while the user is at the bottom: scrolling
// up to reread stops it until they come back down or send something. The interview and
// the resume and question chats share it.
import { nextTick, watch, type Ref, type WatchSource } from 'vue'

/** How near the bottom still counts as at it, so a line of slack doesn't unpin. */
const PINNED_WITHIN = 48

/** `growth` is everything that makes the list longer: messages, their text, the status line. */
export function usePinnedScroll(scroller: Readonly<Ref<HTMLElement | null>>, growth: WatchSource) {
    let pinned = true
    let frameDue = false

    function onScroll() {
        const el = scroller.value
        if (el) pinned = el.scrollHeight - el.scrollTop - el.clientHeight < PINNED_WITHIN
    }

    async function scrollDown() {
        await nextTick()
        const toBottom = () => scroller.value?.scrollTo({ top: scroller.value.scrollHeight })
        toBottom()
        // One frame for a whole burst, and a hidden window, which runs none, holds only the one.
        if (frameDue) return
        frameDue = true
        // MarkdownView holds the last text of a burst for a frame, so the list grows once more after this.
        requestAnimationFrame(() => {
            frameDue = false
            if (pinned) toBottom()
        })
    }

    /** Follows again from the bottom, as after the user sends something. */
    function pin() {
        pinned = true
        return scrollDown()
    }

    watch(growth, () => {
        if (pinned) void scrollDown()
    })

    return { onScroll, pin, scrollDown }
}
