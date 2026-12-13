// A skeleton shows only after a delay, keeps the timing of one it replaces, and once seen is
// held for a minimum time.
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import {
    clearRenderTimes,
    MIN_VISIBLE_MS,
    REVEAL_DELAY_MS,
    recordRenderTime,
    rendersFast,
    revealHold,
    useSkeletonReveal,
} from '../../../src/composables/skeletonReveal'

const Skeleton = defineComponent({
    setup() {
        const style = useSkeletonReveal()
        return () => h('div', { style })
    },
})
const delayOf = (wrapper: ReturnType<typeof mount>) =>
    (wrapper.element as HTMLElement).style.animationDelay

// Module state outlives a test, so each starts well clear of the last one's skeletons.
let clock = 0
beforeEach(() => {
    clock += 1e6
    vi.spyOn(performance, 'now').mockImplementation(() => clock)
    localStorage.clear()
})
afterEach(() => vi.restoreAllMocks())

describe('useSkeletonReveal', () => {
    it('starts a lone skeleton invisible, fading in after the reveal delay', () => {
        const wrapper = mount(Skeleton)
        expect(delayOf(wrapper)).toBe(`${REVEAL_DELAY_MS}ms`)
        wrapper.unmount()
    })

    it('keeps the timing of a skeleton it replaces in the same moment', () => {
        const first = mount(Skeleton)
        clock += 300
        first.unmount()
        const next = mount(Skeleton)
        expect(delayOf(next)).toBe(`${REVEAL_DELAY_MS - 300}ms`)
        next.unmount()
    })

    it('starts over once the last skeleton has been gone a while', () => {
        mount(Skeleton).unmount()
        clock += 1000
        const next = mount(Skeleton)
        expect(delayOf(next)).toBe(`${REVEAL_DELAY_MS}ms`)
        next.unmount()
    })
})

describe('revealHold', () => {
    it('holds nothing before the skeleton shows', () => {
        const wrapper = mount(Skeleton)
        clock += REVEAL_DELAY_MS - 1
        expect(revealHold()).toBe(0)
        wrapper.unmount()
    })

    it('holds a seen skeleton until its minimum time is up, then nothing', () => {
        const wrapper = mount(Skeleton)
        clock += REVEAL_DELAY_MS + 50
        expect(revealHold()).toBe(MIN_VISIBLE_MS - 50)
        clock += MIN_VISIBLE_MS
        expect(revealHold()).toBe(0)
        wrapper.unmount()
    })

    it('holds nothing with no skeleton up', () => {
        mount(Skeleton).unmount()
        clock += REVEAL_DELAY_MS + 50
        expect(revealHold()).toBe(0)
    })
})

describe('rendersFast', () => {
    it('is true only for a stored render time under the reveal delay', () => {
        expect(rendersFast('page')).toBe(false)
        recordRenderTime('page', REVEAL_DELAY_MS - 1)
        expect(rendersFast('page')).toBe(true)
        recordRenderTime('page', REVEAL_DELAY_MS)
        expect(rendersFast('page')).toBe(false)
    })

    it('is false for every page once the times are cleared', () => {
        recordRenderTime('page', 10)
        recordRenderTime('other', 10)
        clearRenderTimes()
        expect(rendersFast('page')).toBe(false)
        expect(rendersFast('other')).toBe(false)
    })

    it('keeps other pages when recording one, and ignores what is not a time', () => {
        localStorage.setItem('pageRenderTimes', JSON.stringify({ other: 'fast', kept: 10 }))
        recordRenderTime('page', 10)
        expect(rendersFast('kept')).toBe(true)
        expect(rendersFast('other')).toBe(false)
    })
})
