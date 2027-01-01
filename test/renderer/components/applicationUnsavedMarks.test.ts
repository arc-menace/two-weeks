// The store's record of which applications have unsaved edits, once the tabs or the board's modal
// that set it goes away. A mark left behind would refuse that application's undo (UNDO-10).
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h, reactive } from 'vue'
import ApplicationDetailsModal from '../../../src/components/application/ApplicationDetailsModal.vue'
import ApplicationTabs from '../../../src/components/application/ApplicationTabs.vue'
import { useTabStore } from '../../../src/store/tabs'
import { fakeApi } from '../helpers/api'
import { application, seedSearch } from '../helpers/home'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

beforeAll(() => {
    HTMLElement.prototype.scrollIntoView = () => {}
    // jsdom has no modal dialogs.
    Object.assign(HTMLDialogElement.prototype, {
        showModal(this: HTMLDialogElement) {
            this.setAttribute('open', '')
        },
        close(this: HTMLDialogElement) {
            this.removeAttribute('open')
            this.dispatchEvent(new Event('close'))
        },
    })
})

const draft = reactive({ dirty: false })
const Details = defineComponent({
    setup(_, { expose }) {
        expose({
            get dirty() {
                return draft.dirty
            },
            save: () => Promise.resolve(true),
            discard: () => (draft.dirty = false),
        })
        return () => h('div')
    },
})

const global = { stubs: { ApplicationTrackerDetails: Details } }
const marked = () => [...useTabStore().dirtyApplicationTabs]
let wrapper: VueWrapper
let id: string

beforeEach(() => {
    localStorage.clear()
    fakeApi()
    draft.dirty = false
    const tracker = application([], 'Engineer')
    id = tracker.id
    seedSearch({}, [tracker])
})
afterEach(() => wrapper.unmount())

/** What each view exposes, spelled out since typed lint can't read a .vue's types. */
type Exposed = {
    open: (id: string) => Promise<void>
    confirmAll: () => Promise<boolean>
    requestClose: () => Promise<boolean>
}
/** Shows the application, and returns the view's way out. */
type Open = () => Promise<() => Promise<boolean>>

const views: { name: string; open: Open }[] = [
    {
        name: 'the tabs',
        open: async () => {
            useTabStore().ensureTabLayout()
            wrapper = mount(ApplicationTabs, { attachTo: document.body, global })
            await flushPromises()
            return () => (wrapper.vm as unknown as Exposed).confirmAll()
        },
    },
    {
        name: "the board's modal",
        open: async () => {
            wrapper = mount(ApplicationDetailsModal, { attachTo: document.body, global })
            const modal = wrapper.vm as unknown as Exposed
            await modal.open(id)
            return () => modal.requestClose()
        },
    },
]

describe.each(views)('unsaved edits in $name', ({ open }) => {
    it('are unmarked when discarded on the way out, even if the view goes at once', async () => {
        const settle = await open()
        draft.dirty = true
        await flushPromises()
        expect(marked()).toEqual([id])

        const left = settle().then((may) => {
            if (may) wrapper.unmount()
            return may
        })
        await flushPromises()
        const discard = wrapper.findAll('button').find((b) => b.text() === 'Discard')
        await discard!.trigger('click')

        expect(await left).toBe(true)
        expect(marked()).toEqual([])
    })

    // Typed after the leave prompt let go, while the next page was still loading.
    it('are unmarked when the view goes with them', async () => {
        await open()
        draft.dirty = true
        await flushPromises()

        wrapper.unmount()

        expect(marked()).toEqual([])
    })
})
