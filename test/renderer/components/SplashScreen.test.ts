// The splash tells App when the logo has stopped moving (the cue to fetch pages in the background) apart
// from when it is over, which still waits out the hold (APP-1) and the data.
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The logo picks its variant off the OS theme, which is read on import.
vi.hoisted(() => {
    window.matchMedia = (() => ({ matches: false, addEventListener() {} })) as never
})
import AppLogo from '../../../src/components/layout/AppLogo.vue'
import SplashScreen from '../../../src/components/layout/SplashScreen.vue'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

function mountSplash(ready: boolean) {
    const wrapper = mount(SplashScreen, { props: { ready }, global: { stubs: { AppLogo: true } } })
    const endReveal = () => wrapper.findComponent(AppLogo).vm.$emit('done')
    return { wrapper, endReveal }
}

describe('revealed', () => {
    it('is not emitted while the logo is still animating', () => {
        const { wrapper } = mountSplash(true)
        vi.advanceTimersByTime(10_000)
        expect(wrapper.emitted('revealed')).toBeUndefined()
    })

    it('is emitted once, as the animation ends, before the hold is over', () => {
        const { wrapper, endReveal } = mountSplash(true)
        endReveal()
        expect(wrapper.emitted('revealed')).toHaveLength(1)
        expect(wrapper.emitted('finished')).toBeUndefined()
        vi.advanceTimersByTime(10_000)
        expect(wrapper.emitted('revealed')).toHaveLength(1)
    })

    it('is emitted whether or not the data is in', () => {
        const { wrapper, endReveal } = mountSplash(false)
        endReveal()
        expect(wrapper.emitted('revealed')).toHaveLength(1)
    })
})

describe('finished', () => {
    it('waits a second after the animation ends', () => {
        const { wrapper, endReveal } = mountSplash(true)
        endReveal()
        vi.advanceTimersByTime(999)
        expect(wrapper.emitted('finished')).toBeUndefined()
        vi.advanceTimersByTime(1)
        expect(wrapper.emitted('finished')).toHaveLength(1)
    })

    it('waits for the data when it outlasts the hold', async () => {
        const { wrapper, endReveal } = mountSplash(false)
        endReveal()
        vi.advanceTimersByTime(5000)
        expect(wrapper.emitted('finished')).toBeUndefined()
        await wrapper.setProps({ ready: true })
        expect(wrapper.emitted('finished')).toHaveLength(1)
    })
})
