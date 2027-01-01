// A streaming reply changes its text many times a frame. The view shows the first change at once
// and then at most one render a frame, always of the latest text.
import { mount } from '@vue/test-utils'
import { marked } from 'marked'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MarkdownView from '../../../src/components/ui/MarkdownView.vue'

const frames = new Map<number, FrameRequestCallback>()
let lastFrame = 0
/** Runs the frame the browser would paint next. */
function paintFrame() {
    const due = [...frames.values()]
    frames.clear()
    due.forEach((run) => run(0))
}

beforeEach(() => {
    frames.clear()
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
        frames.set(++lastFrame, run)
        return lastFrame
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
})

afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

const mountView = (source: string) => mount(MarkdownView, { props: { source } })

describe('MarkdownView', () => {
    it('renders its first text as it mounts, with no frame to wait for', () => {
        expect(mountView('**Hi**').find('strong').text()).toBe('Hi')
    })

    it('renders a lone change at once', async () => {
        const wrapper = mountView('one')
        await wrapper.setProps({ source: 'two' })
        expect(wrapper.text()).toBe('two')
    })

    it('renders only the latest of several changes in a frame', async () => {
        const wrapper = mountView('a')
        const parse = vi.spyOn(marked, 'parse')
        await wrapper.setProps({ source: 'a b' })
        await wrapper.setProps({ source: 'a b c' })
        await wrapper.setProps({ source: 'a b c d' })
        expect(wrapper.text()).toBe('a b')

        paintFrame()
        await wrapper.vm.$nextTick()
        expect(wrapper.text()).toBe('a b c d')
        expect(parse).toHaveBeenCalledTimes(2)
    })

    it('keeps to one render a frame for as long as the text keeps changing', async () => {
        const wrapper = mountView('a')
        await wrapper.setProps({ source: 'b' })
        await wrapper.setProps({ source: 'c' })
        paintFrame()
        await wrapper.setProps({ source: 'd' })
        expect(wrapper.text()).toBe('c')

        paintFrame()
        await wrapper.vm.$nextTick()
        expect(wrapper.text()).toBe('d')
    })

    it('renders at once again after a frame with nothing waiting', async () => {
        const wrapper = mountView('a')
        await wrapper.setProps({ source: 'b' })
        paintFrame()
        await wrapper.setProps({ source: 'c' })
        expect(wrapper.text()).toBe('c')
    })

    it('holds nothing back in a hidden window, which paints no frames', async () => {
        vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
        const wrapper = mountView('a')
        await wrapper.setProps({ source: 'b' })
        await wrapper.setProps({ source: 'c' })
        expect(wrapper.text()).toBe('c')
    })

    it('leaves no frame behind when it unmounts', async () => {
        const wrapper = mountView('a')
        await wrapper.setProps({ source: 'b' })
        wrapper.unmount()
        expect(frames.size).toBe(0)
    })
})
