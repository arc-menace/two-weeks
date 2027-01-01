// Whether the header's folded sort and filters are open, which outlasts the header itself.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import ApplicationListHeader from '../../../src/components/application/ApplicationListHeader.vue'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

/** The row needs 1000px. jsdom has no layout, so the test sets the width it gets. */
const NEEDED = 1000
let width: number
let resized: () => void
let wrapper: VueWrapper

beforeEach(() => {
    localStorage.clear()
    width = 500
    vi.stubGlobal(
        'ResizeObserver',
        class {
            constructor(callback: () => void) {
                resized = callback
            }
            observe() {
                resized()
            }
            disconnect() {}
        },
    )
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width)
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(NEEDED)
})

afterEach(() => {
    wrapper.unmount()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

async function open() {
    wrapper = mount(ApplicationListHeader)
    await nextTick()
}

async function resize(to: number) {
    width = to
    resized()
    await nextTick()
    await nextTick()
}

const toggle = () => wrapper.find('[aria-controls^="list-filters"]')
const isOpen = () => toggle().attributes('aria-expanded') === 'true'

// covers APPS-HDR-17
it('starts closed, and is as it was left when the header comes back', async () => {
    await open()
    expect(isOpen()).toBe(false)
    await toggle().trigger('click')
    wrapper.unmount()

    await open()
    expect(isOpen()).toBe(true)
    await toggle().trigger('click')
    wrapper.unmount()

    await open()
    expect(isOpen()).toBe(false)
})

it('stays open through a width that needs no toggle', async () => {
    await open()
    await toggle().trigger('click')
    await resize(NEEDED)
    expect(toggle().exists()).toBe(false)
    await resize(500)
    expect(isOpen()).toBe(true)
})
