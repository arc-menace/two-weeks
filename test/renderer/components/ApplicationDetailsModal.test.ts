// The board's modal around an application's details: what closes it, and what happens to
// unsaved edits when it does. The details themselves are stubbed; their own suite covers them.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, reactive } from 'vue'
import ApplicationDetailsModal from '../../../src/components/application/ApplicationDetailsModal.vue'
import { recordUndo, resetUndo, setUndoScope } from '../../../src/composables/undo'
import { useApplicationStore } from '../../../src/store/applications'
import { useUserStore } from '../../../src/store/user'
import { seedApplicationTrackers } from '../helpers/applications'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildApplicationTracker, buildJobListing, buildUser } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

beforeAll(() => {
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

const FIRST = buildApplicationTracker({
    id: 'first',
    jobListing: buildJobListing({ jobTitle: 'Engineer' }),
})
const SECOND = buildApplicationTracker({ id: 'second' })

/** The stubbed details' draft, as the modal sees it. */
const draft = reactive({ dirty: false, saves: true })
const save = vi.fn(() => {
    if (draft.saves) draft.dirty = false
    return Promise.resolve(draft.saves)
})
const discard = vi.fn(() => {
    draft.dirty = false
})

const Details = defineComponent({
    props: { trackerId: { type: String, required: true } },
    setup(props, { expose, slots }) {
        expose({
            get dirty() {
                return draft.dirty
            },
            save,
            discard,
        })
        return () =>
            h('div', { 'data-details': props.trackerId }, [
                h('input', { 'data-field': '' }),
                slots['header-end']?.(),
            ])
    },
})

let api: FakeApi
let releaseUndo: () => void
let wrapper: VueWrapper<InstanceType<typeof ApplicationDetailsModal>>

beforeEach(() => {
    api = fakeApi()
    resetUndo()
    releaseUndo = setUndoScope(() => 'board')
    draft.dirty = false
    draft.saves = true
    save.mockClear()
    discard.mockClear()
    seedApplicationTrackers([FIRST, SECOND])
})

afterEach(() => {
    wrapper.unmount()
    releaseUndo()
})

async function openModal(id = FIRST.id) {
    wrapper = mount(ApplicationDetailsModal, {
        attachTo: document.body,
        global: { stubs: { ApplicationTrackerDetails: Details } },
    })
    await wrapper.vm.open(id)
    await flushPromises()
}

const modal = () => wrapper.find('dialog')
const isOpen = () => modal().attributes('open') !== undefined
const shownId = () => wrapper.find('[data-details]').attributes('data-details')
const prompt = () => wrapper.findAll('dialog')[1]
const answer = async (label: string) => {
    await prompt()
        .findAll('button')
        .find((b) => b.text() === label)!
        .trigger('click')
    await flushPromises()
}
const close = async () => {
    await wrapper.find('button[aria-label="Close"]').trigger('click')
    await flushPromises()
}
const press = async (selector: string, init: KeyboardEventInit) => {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
    wrapper.find(selector).element.dispatchEvent(event)
    await flushPromises()
    return event
}

// covers APPS-BOARD-6
describe('opening', () => {
    it("shows the application's details, named for its title", async () => {
        await openModal()
        expect(isOpen()).toBe(true)
        expect(shownId()).toBe('first')
        expect(modal().attributes('aria-label')).toBe('Engineer')
    })

    it('stays closed for an application that is gone', async () => {
        await openModal('missing')
        expect(isOpen()).toBe(false)
    })

    it('settles the unsaved edits of the one it shows before showing another', async () => {
        await openModal()
        draft.dirty = true
        void wrapper.vm.open(SECOND.id)
        await flushPromises()
        expect(shownId()).toBe('first')
        await answer('Cancel')
        expect(shownId()).toBe('first')

        void wrapper.vm.open(SECOND.id)
        await flushPromises()
        await answer('Discard')
        expect(shownId()).toBe('second')
    })
})

// covers APPS-BOARD-7
describe('closing', () => {
    it('closes at once with nothing unsaved, and drops the details', async () => {
        await openModal()
        await close()
        expect(isOpen()).toBe(false)
        expect(wrapper.find('[data-details]').exists()).toBe(false)
    })

    it('asks about unsaved edits, and stays open on Cancel', async () => {
        await openModal()
        draft.dirty = true
        await close()
        expect(prompt().text()).toContain('“Engineer” has edits that have not been saved.')
        await answer('Cancel')
        expect(isOpen()).toBe(true)
        expect(save).not.toHaveBeenCalled()
        expect(discard).not.toHaveBeenCalled()
    })

    it('drops the edits on Discard and writes them on Save', async () => {
        await openModal()
        draft.dirty = true
        await close()
        await answer('Discard')
        expect(discard).toHaveBeenCalledOnce()
        expect(isOpen()).toBe(false)

        await wrapper.vm.open(FIRST.id)
        draft.dirty = true
        await close()
        await answer('Save')
        expect(save).toHaveBeenCalledOnce()
        expect(isOpen()).toBe(false)
    })

    it('stays open when the save fails, so its error can be read', async () => {
        await openModal()
        draft.dirty = true
        draft.saves = false
        await close()
        await answer('Save')
        expect(isOpen()).toBe(true)
        expect(shownId()).toBe('first')
    })

    it('saves without asking once the user chose that', async () => {
        useUserStore().user = buildUser({ saveEditsWithoutAsking: true })
        await openModal()
        draft.dirty = true
        await close()
        expect(save).toHaveBeenCalledOnce()
        expect(isOpen()).toBe(false)
    })

    it('closes on Escape as the button does', async () => {
        await openModal()
        draft.dirty = true
        const event = await press('[data-field]', { key: 'Escape' })
        expect(event.defaultPrevented).toBe(true)
        expect(isOpen()).toBe(true)
        await answer('Discard')
        expect(isOpen()).toBe(false)
    })

    it('leaves an Escape that a field inside already used', async () => {
        await openModal()
        const field = wrapper.find('[data-field]')
        field.element.addEventListener('keydown', (e) => e.preventDefault())
        await press('[data-field]', { key: 'Escape' })
        expect(isOpen()).toBe(true)
    })

    describe('on a click outside', () => {
        const mouse = (type: string, target: Element, at: number) =>
            target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: at, clientY: at }))
        const INSIDE = 50
        const OUTSIDE = 500

        beforeEach(async () => {
            await openModal()
            vi.spyOn(modal().element, 'getBoundingClientRect').mockReturnValue(
                new DOMRect(0, 0, 100, 100),
            )
        })

        it('closes, asking about unsaved edits first', async () => {
            draft.dirty = true
            mouse('pointerdown', modal().element, OUTSIDE)
            mouse('click', modal().element, OUTSIDE)
            await flushPromises()
            expect(isOpen()).toBe(true)
            await answer('Discard')
            expect(isOpen()).toBe(false)
        })

        it('stays open for a press that began inside', async () => {
            // A drag's click lands on what both ends share, the dialog.
            mouse('pointerdown', wrapper.find('[data-field]').element, INSIDE)
            mouse('click', modal().element, OUTSIDE)
            await flushPromises()
            expect(isOpen()).toBe(true)
        })
    })

    it('closes when its application is deleted', async () => {
        await openModal()
        api.deleteApplicationTracker.mockResolvedValue(true)
        await useApplicationStore().deleteApplicationTracker(FIRST.id)
        await flushPromises()
        expect(isOpen()).toBe(false)
    })
})

// covers APPS-BOARD-8
describe('the save shortcut', () => {
    it('saves a changed draft and keeps the modal open', async () => {
        await openModal()
        draft.dirty = true
        const event = await press('[data-field]', { key: 's', code: 'KeyS', ctrlKey: true })
        expect(event.defaultPrevented).toBe(true)
        expect(save).toHaveBeenCalledOnce()
        expect(isOpen()).toBe(true)
    })

    it('undoes outside a text field, which keeps its own undo', async () => {
        await openModal()
        const typed = await press('[data-field]', { key: 'z', code: 'KeyZ', ctrlKey: true })
        expect(typed.defaultPrevented).toBe(false)
        const pressed = await press('button[aria-label="Close"]', {
            key: 'z',
            code: 'KeyZ',
            ctrlKey: true,
        })
        expect(pressed.defaultPrevented).toBe(true)
        expect(isOpen()).toBe(true)
    })

    // covers UNDO-10
    it('does not let an undo delete the application while its draft is unsaved', async () => {
        await openModal()
        const remove = vi.fn(() => useApplicationStore().replayApplicationTrackerDelete(FIRST.id))
        api.deleteApplicationTracker.mockResolvedValue(true)
        const pressUndo = () =>
            press('button[aria-label="Close"]', { key: 'z', code: 'KeyZ', ctrlKey: true })
        draft.dirty = true
        await flushPromises()
        recordUndo({ undo: remove, redo: () => true })
        await pressUndo()
        expect(remove).toHaveBeenCalledOnce()
        expect(api.deleteApplicationTracker).not.toHaveBeenCalled()
        expect(isOpen()).toBe(true)

        draft.dirty = false
        await flushPromises()
        recordUndo({ undo: remove, redo: () => true })
        await pressUndo()
        expect(api.deleteApplicationTracker).toHaveBeenCalledOnce()
    })

    it('does nothing with no changes', async () => {
        await openModal()
        await press('[data-field]', { key: 's', code: 'KeyS', ctrlKey: true })
        expect(save).not.toHaveBeenCalled()
    })
})
