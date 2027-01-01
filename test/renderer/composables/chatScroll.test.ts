// A chat follows new text while the user is at the bottom. MarkdownView can hold a burst's last
// text for a frame, so the list is scrolled again on the next one, unless the user has scrolled up.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { usePinnedScroll } from '../../../src/composables/chatScroll'

let frames: FrameRequestCallback[] = []
function paintFrame() {
    const due = frames
    frames = []
    due.forEach((run) => run(0))
}

beforeEach(() => {
    frames = []
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => frames.push(run))
})
afterEach(() => vi.unstubAllGlobals())

/** A scroller 100 tall whose content height is `height.value`, scrolled to `top`. */
function chat() {
    const height = { value: 500 }
    const el = document.createElement('div')
    let top = 400
    Object.defineProperties(el, {
        scrollHeight: { get: () => height.value },
        clientHeight: { get: () => 100 },
        scrollTop: { get: () => top, set: (value: number) => (top = value) },
    })
    const scrollTo = vi.fn((to: ScrollToOptions) => (top = (to.top ?? 0) - 100))
    el.scrollTo = scrollTo as unknown as typeof el.scrollTo
    const growth = ref(0)
    const scroll = usePinnedScroll(ref(el), growth)
    /** The list grows now by `now`, and by `later` once its last text renders, a frame on. */
    async function grow(now: number, later = 0) {
        height.value += now
        growth.value++
        await nextTick()
        await nextTick()
        height.value += later
    }
    const atBottom = () => el.scrollTop === height.value - 100
    return { el, grow, atBottom, scrollTo, ...scroll }
}

describe('usePinnedScroll', () => {
    it('follows text that grows the list', async () => {
        const { grow, atBottom } = chat()
        await grow(50)
        expect(atBottom()).toBe(true)
    })

    it('follows text that lands a frame later', async () => {
        const { grow, atBottom } = chat()
        await grow(50, 30)
        expect(atBottom()).toBe(false)
        paintFrame()
        expect(atBottom()).toBe(true)
    })

    it('scrolls once on that frame, however many changes came before it', async () => {
        const { grow, scrollTo } = chat()
        await grow(10)
        await grow(10)
        await grow(10, 30)
        expect(frames).toHaveLength(1)
        scrollTo.mockClear()
        paintFrame()
        expect(scrollTo).toHaveBeenCalledOnce()
    })

    it('asks for a frame again once the last one has run', async () => {
        const { grow, atBottom } = chat()
        await grow(10)
        paintFrame()
        await grow(10, 30)
        paintFrame()
        expect(atBottom()).toBe(true)
    })

    it('leaves the list alone on that frame once the user has scrolled up', async () => {
        const { el, grow, onScroll } = chat()
        await grow(50, 30)
        el.scrollTop = 0
        onScroll()
        paintFrame()
        expect(el.scrollTop).toBe(0)
    })

    it('does not follow new text while the user is scrolled up', async () => {
        const { el, grow, onScroll } = chat()
        el.scrollTop = 0
        onScroll()
        await grow(50)
        paintFrame()
        expect(el.scrollTop).toBe(0)
    })
})
