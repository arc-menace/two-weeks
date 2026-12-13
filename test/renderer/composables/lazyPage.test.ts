// Each test makes its own lazyPage: the loaded page and first-visit flag are per page.
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, onMounted } from 'vue'
import { createMemoryHistory, createRouter, onBeforeRouteLeave, RouterView } from 'vue-router'
import { lazyPage } from '../../../src/composables/lazyPage'
import { useSkeletonReveal } from '../../../src/composables/skeletonReveal'

const Skeleton = () => h('p', 'skeleton')
const Failed = defineComponent({
    emits: ['retry'],
    setup:
        (_, { emit }) =>
        () =>
            h('button', { onClick: () => emit('retry') }, 'failed'),
})
const Page = defineComponent({ render: () => h('p', 'page') })
// A skeleton on the real reveal timing.
const Fading = defineComponent({
    setup() {
        useSkeletonReveal()
        return () => h('p', 'skeleton')
    },
})
const loads = (component = Page) => vi.fn(() => Promise.resolve({ default: component }))

/** Mounts the route component and waits for the swap. */
async function mountShown(component: ReturnType<typeof lazyPage>['component']) {
    const wrapper = mount(component)
    await vi.waitFor(() => expect(wrapper.text()).toBe('page'))
    return wrapper
}

describe('lazyPage', () => {
    beforeEach(() => localStorage.clear())

    it('shows the skeleton on the first render, then the page after a painted frame', async () => {
        const { component } = lazyPage('test', loads(), Skeleton, Failed)
        const wrapper = mount(component)
        expect(wrapper.text()).toBe('skeleton')

        // Loaded, but the frame hasn't painted yet.
        await flushPromises()
        expect(wrapper.text()).toBe('skeleton')

        await vi.waitFor(() => expect(wrapper.text()).toBe('page'))
    })

    it('shows the page directly once it has been shown', async () => {
        const load = loads()
        const { component } = lazyPage('test', load, Skeleton, Failed)
        ;(await mountShown(component)).unmount()

        expect(mount(component).text()).toBe('page')
        expect(load).toHaveBeenCalledOnce()
    })

    it('keeps the skeleton frame for a page whose first visit left before it drew', async () => {
        const load = loads()
        // A name of its own: the last test's render time can be stored after beforeEach cleared it.
        const { component } = lazyPage('abandoned', load, Skeleton, Failed)
        mount(component).unmount()
        // Long enough for the abandoned visit's load and frame to settle.
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 20)))

        const wrapper = mount(component)
        expect(wrapper.text()).toBe('skeleton')
        await vi.waitFor(() => expect(wrapper.text()).toBe('page'))
    })

    it('mounts the page without a frame when the window is hidden, where none fires', async () => {
        const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
        const raf = vi.spyOn(window, 'requestAnimationFrame')
        const wrapper = mount(lazyPage('test', loads(), Skeleton, Failed).component)

        await flushPromises()
        expect(wrapper.text()).toBe('page')
        expect(raf).not.toHaveBeenCalled()
        hidden.mockRestore()
        raf.mockRestore()
    })

    it('still gives a prefetched page its skeleton frame on the first visit', async () => {
        const load = loads()
        const { component, prefetch } = lazyPage('test', load, Skeleton, Failed)
        await prefetch()

        const wrapper = mount(component)
        expect(wrapper.text()).toBe('skeleton')
        await vi.waitFor(() => expect(wrapper.text()).toBe('page'))
        expect(load).toHaveBeenCalledOnce()
    })

    it('mounts a prefetched page directly when its last first render was fast', async () => {
        localStorage.setItem('pageRenderTimes', JSON.stringify({ test: 20 }))
        const { component, prefetch } = lazyPage('test', loads(), Skeleton, Failed)
        await prefetch()
        expect(mount(component).text()).toBe('page')
    })

    it('keeps the skeleton for a page whose last first render was slow', async () => {
        localStorage.setItem('pageRenderTimes', JSON.stringify({ test: 250 }))
        const { component, prefetch } = lazyPage('test', loads(), Skeleton, Failed)
        await prefetch()
        expect(mount(component).text()).toBe('skeleton')
    })

    it('stores how long the first render took', async () => {
        await mountShown(lazyPage('test', loads(), Skeleton, Failed).component)
        const stored = JSON.parse(localStorage.getItem('pageRenderTimes') ?? '{}') as {
            test?: unknown
        }
        expect(typeof stored.test).toBe('number')
    })

    it('keeps a skeleton that has shown over the rendered page for its minimum time', async () => {
        // Far from any earlier test's skeleton, so this one starts its own timing.
        let clock = 1e6
        const now = vi.spyOn(performance, 'now').mockImplementation(() => clock)
        // Rendered after the skeleton's reveal delay, 250ms short of its minimum.
        const load = vi.fn(async () => {
            await Promise.resolve() // Past the skeleton's mount, which starts its timing.
            clock += 150
            return { default: Page }
        })
        const wrapper = mount(lazyPage('test', load, Fading, Failed).component)

        await vi.waitFor(() => expect(wrapper.text()).toContain('page'))
        expect(wrapper.text()).toBe('pageskeleton')
        expect(wrapper.find('[inert]').exists()).toBe(true)
        await vi.waitFor(() => expect(wrapper.text()).toBe('page'))
        expect(wrapper.find('[inert]').exists()).toBe(false)
        now.mockRestore()
    })

    it('drops a skeleton still unseen when the page renders, even if the paint lands after its reveal', async () => {
        let clock = 2e6
        const now = vi.spyOn(performance, 'now').mockImplementation(() => clock)
        // Renders well inside the reveal delay, then its paint runs past it.
        const SlowPaint = defineComponent({
            setup() {
                onMounted(() => requestAnimationFrame(() => (clock += 100)))
                return () => h('p', 'page')
            },
        })
        const load = vi.fn(async () => {
            await Promise.resolve()
            clock += 50
            return { default: SlowPaint }
        })
        const wrapper = mount(lazyPage('test', load, Fading, Failed).component)

        await vi.waitFor(() => expect(wrapper.text()).toContain('page'))
        expect(wrapper.text()).toBe('page')
        now.mockRestore()
    })

    it('loads again on the next visit after a failed load', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        const load = vi
            .fn()
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce({ default: Page })
        const { component } = lazyPage('test', load, Skeleton, Failed)

        const failed = mount(component)
        await vi.waitFor(() => expect(failed.text()).toBe('failed'))
        expect(error).toHaveBeenCalled()
        failed.unmount()

        await mountShown(component)
        expect(load).toHaveBeenCalledTimes(2)
        error.mockRestore()
    })

    it('swaps the skeleton for the failed view, whose retry loads the page', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        const load = vi
            .fn()
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce({ default: Page })
        const wrapper = mount(lazyPage('test', load, Skeleton, Failed).component)
        await vi.waitFor(() => expect(wrapper.text()).toBe('failed'))

        await wrapper.find('button').trigger('click')
        // Back to the skeleton while the second load runs.
        expect(wrapper.text()).toBe('skeleton')
        await vi.waitFor(() => expect(wrapper.text()).toBe('page'))
        expect(load).toHaveBeenCalledTimes(2)
        error.mockRestore()
    })

    it('keeps a leave guard set inside the page working', async () => {
        const Guarded = defineComponent({
            setup() {
                onBeforeRouteLeave(() => false)
                return () => h('p', 'page')
            },
        })
        const router = createRouter({
            history: createMemoryHistory(),
            routes: [
                {
                    path: '/a',
                    component: lazyPage('test', loads(Guarded), Skeleton, Failed).component,
                },
                { path: '/b', component: Page },
            ],
        })
        await router.push('/a')
        const wrapper = mount(RouterView, { global: { plugins: [router] } })
        await vi.waitFor(() => expect(wrapper.text()).toBe('page'))

        await router.push('/b')
        expect(router.currentRoute.value.path).toBe('/a')
    })
})
