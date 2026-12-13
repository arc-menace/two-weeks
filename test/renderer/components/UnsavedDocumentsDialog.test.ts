// The prompt for leaving the resume page with several unsaved documents (RES-152):
// one list, Save or Discard per document, answered together.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import UnsavedDocumentsDialog from '../../../src/components/resume/UnsavedDocumentsDialog.vue'
import type { UnsavedAnswers, UnsavedItem } from '../../../src/composables/documentTabs'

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

const ITEMS: UnsavedItem[] = [
    { key: 'markdown:jobs/Acme - Engineer/Resume', name: 'Resume', detail: 'jobs/Acme - Engineer' },
    { key: 'markdown:Classic Resume', name: 'Classic Resume', detail: '' },
    { key: 'style:Classic Resume', name: 'Classic Resume style', detail: '' },
]

type Dialog = { ask: (items: UnsavedItem[]) => Promise<UnsavedAnswers | null> }

let wrapper: VueWrapper
let answer: Promise<UnsavedAnswers | null>

beforeEach(() => {
    wrapper = mount(UnsavedDocumentsDialog)
})

afterEach(() => wrapper.unmount())

async function ask(items = ITEMS) {
    answer = (wrapper.vm as unknown as Dialog).ask(items)
    await flushPromises()
}

const dialog = () => wrapper.find('dialog')
const rows = () => wrapper.findAll('li')
const button = (label: string) => wrapper.findAll('button').find((b) => b.text() === label)!
/** A row's Save or Discard button. */
const option = (row: number, label: 'Save' | 'Discard') =>
    rows()
        [row].findAll('button')
        .find((b) => b.text() === label)!
const picked = () =>
    rows().map(
        (row) =>
            row
                .findAll('button')
                .find((b) => b.attributes('aria-pressed') === 'true')
                ?.text() ?? null,
    )
/** The confirm button, last in the dialog. */
const confirm = () => wrapper.findAll('button').at(-1)!

describe('the list', () => {
    it('opens with the count and a row per item, each with its folder', async () => {
        await ask()
        expect(dialog().attributes('open')).toBeDefined()
        expect(wrapper.find('h2').text()).toBe('Save your changes?')
        expect(wrapper.text()).toContain('3 documents have edits that have not been saved.')
        expect(rows().map((row) => row.find('.font-medium').text())).toEqual([
            'Resume',
            'Classic Resume',
            'Classic Resume style',
        ])
        expect(rows()[0].text()).toContain('jobs/Acme - Engineer')
    })

    it('names each choice group by its document and folder', async () => {
        await ask()
        expect(wrapper.findAll('[role="group"]').map((g) => g.attributes('aria-label'))).toEqual([
            'Resume, jobs/Acme - Engineer',
            'Classic Resume',
            'Classic Resume style',
        ])
    })

    it('starts every row on Save', async () => {
        await ask()
        expect(picked()).toEqual(['Save', 'Save', 'Save'])
    })

    it('switches one row without touching the others', async () => {
        await ask()
        await option(1, 'Discard').trigger('click')
        expect(picked()).toEqual(['Save', 'Discard', 'Save'])
        await option(1, 'Save').trigger('click')
        expect(picked()).toEqual(['Save', 'Save', 'Save'])
    })

    it('sets every row with "Discard all" and "Save all"', async () => {
        await ask()
        await button('Discard all').trigger('click')
        expect(picked()).toEqual(['Discard', 'Discard', 'Discard'])
        await option(0, 'Save').trigger('click')
        // The first "Save all" is the one above the list; the confirm button now reads otherwise.
        await button('Save all').trigger('click')
        expect(picked()).toEqual(['Save', 'Save', 'Save'])
    })
})

describe('the confirm button', () => {
    it('reads "Save all" when every row saves', async () => {
        await ask()
        expect(confirm().text()).toBe('Save all')
    })

    it('reads "Discard all" when every row discards', async () => {
        await ask()
        await button('Discard all').trigger('click')
        expect(confirm().text()).toBe('Discard all')
    })

    it('counts each when they differ', async () => {
        await ask()
        await option(2, 'Discard').trigger('click')
        expect(confirm().text()).toBe('Save 2, discard 1')
    })
})

describe('answering', () => {
    it('resolves with each choice by key and closes', async () => {
        await ask()
        await option(0, 'Discard').trigger('click')
        await confirm().trigger('click')
        expect(await answer).toEqual({
            'markdown:jobs/Acme - Engineer/Resume': 'discard',
            'markdown:Classic Resume': 'save',
            'style:Classic Resume': 'save',
        })
        expect(dialog().attributes('open')).toBeUndefined()
    })

    it('resolves null on Cancel', async () => {
        await ask()
        await button('Cancel').trigger('click')
        expect(await answer).toBeNull()
        expect(dialog().attributes('open')).toBeUndefined()
    })

    it('resolves null when the dialog is closed with Escape', async () => {
        await ask()
        dialog().element.dispatchEvent(new Event('close'))
        expect(await answer).toBeNull()
    })

    it('starts over on the next ask, every row on Save again', async () => {
        await ask()
        await button('Discard all').trigger('click')
        await button('Cancel').trigger('click')
        await ask(ITEMS.slice(0, 2))
        expect(wrapper.text()).toContain('2 documents have edits')
        expect(picked()).toEqual(['Save', 'Save'])
    })

    it('cancels an earlier ask when asked again', async () => {
        await ask()
        const first = answer
        await ask()
        expect(await first).toBeNull()
        await confirm().trigger('click')
        expect(await answer).not.toBeNull()
    })
})
