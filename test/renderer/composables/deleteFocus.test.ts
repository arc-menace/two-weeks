// After a delete, focus goes to the row in the deleted one's place, else the one before, else the
// list's add button.
import { afterEach, describe, expect, it } from 'vitest'
import {
    findRow,
    neighbourFocus,
    removeRow,
    removeRowById,
} from '../../../src/composables/deleteFocus'

afterEach(() => document.body.replaceChildren())

function mount(html: string) {
    document.body.innerHTML = html
}

const el = (selector: string) => document.querySelector<HTMLElement>(selector)!
/** Removes the row, as the store's change would on the next render. */
const removing = (id: string) => () => {
    findRow(document, id)?.remove()
    return Promise.resolve(true)
}

const LIST = `
    <section data-focus-list>
        <button id="add" data-focus-fallback>Add</button>
        <ul>
            <li data-focus-row="a"><span>A</span><button id="edit-a">Edit</button></li>
            <li data-focus-row="b"><button id="edit-b">Edit</button></li>
            <li data-focus-row="c"><button id="edit-c">Edit</button></li>
        </ul>
    </section>`

describe('removeRow', () => {
    it('focuses the first control of the row that takes the deleted one’s place', async () => {
        mount(LIST)
        await removeRow(findRow(document, 'b'), removing('b'))
        expect(document.activeElement).toBe(el('#edit-c'))
    })

    it('focuses the row before when the last one goes', async () => {
        mount(LIST)
        await removeRow(findRow(document, 'c'), removing('c'))
        expect(document.activeElement).toBe(el('#edit-b'))
    })

    it('focuses the list’s add button when the only row goes', async () => {
        mount(LIST)
        await removeRow(findRow(document, 'a'), removing('a'))
        await removeRow(findRow(document, 'b'), removing('b'))
        await removeRow(findRow(document, 'c'), removing('c'))
        expect(document.activeElement).toBe(el('#add'))
    })

    it('takes the row from any element inside it', async () => {
        mount(LIST)
        await removeRow(el('#edit-a'), removing('a'))
        expect(document.activeElement).toBe(el('#edit-b'))
    })

    it('moves no focus when the delete fails', async () => {
        mount(LIST)
        el('#edit-b').focus()
        const ok = await removeRow(findRow(document, 'b'), () => Promise.resolve(false))
        expect(ok).toBe(false)
        expect(document.activeElement).toBe(el('#edit-b'))
    })

    it('passes over rows with nothing to focus, onward first, then back', async () => {
        mount(`
            <div data-focus-list>
                <div data-focus-row="a"><button id="edit-a">Edit</button></div>
                <div data-focus-row="b"><button id="edit-b">Edit</button></div>
                <div data-focus-row="auto"><span>Auto</span></div>
                <div data-focus-row="off"><button disabled>Edit</button></div>
            </div>`)
        await removeRow(findRow(document, 'b'), removing('b'))
        expect(document.activeElement).toBe(el('#edit-a'))
    })

    it('focuses a row that is itself a control', async () => {
        mount(`
            <div data-focus-list>
                <button data-focus-row="a" id="a">A</button>
                <button data-focus-row="b" id="b">B</button>
            </div>`)
        await removeRow(findRow(document, 'a'), removing('a'))
        expect(document.activeElement).toBe(el('#b'))
    })

    it('counts only its own list’s rows and add button, not those of a list inside a row', async () => {
        mount(`
            <section data-focus-list>
                <button id="add-job" data-focus-fallback>Add job</button>
                <div data-focus-row="job">
                    <button id="edit-job">Edit</button>
                    <div data-focus-list>
                        <div data-focus-row="h1"><button id="edit-h1">Edit</button></div>
                        <div data-focus-row="h2"><button id="edit-h2">Edit</button></div>
                        <button id="add-highlight" data-focus-fallback>Add highlight</button>
                    </div>
                </div>
            </section>`)
        await removeRow(findRow(document, 'h1'), removing('h1'))
        expect(document.activeElement).toBe(el('#edit-h2'))
        await removeRow(findRow(document, 'h2'), removing('h2'))
        expect(document.activeElement).toBe(el('#add-highlight'))
        await removeRow(findRow(document, 'job'), removing('job'))
        expect(document.activeElement).toBe(el('#add-job'))
    })

    it('goes by position, so a neighbour rendered anew still takes focus', async () => {
        mount(LIST)
        await removeRow(findRow(document, 'a'), () => {
            findRow(document, 'a')?.remove()
            const fresh = findRow(document, 'b')!.cloneNode(true) as HTMLElement
            fresh.querySelector('button')!.id = 'fresh-b'
            findRow(document, 'b')!.replaceWith(fresh)
            return Promise.resolve(true)
        })
        expect(document.activeElement).toBe(el('#fresh-b'))
    })

    it('counts only the rows before it that are still there', async () => {
        mount(LIST)
        await removeRow(findRow(document, 'b'), () => {
            findRow(document, 'a')?.remove()
            el('ul').insertAdjacentHTML(
                'beforeend',
                '<li data-focus-row="d"><button id="edit-d">Edit</button></li>',
            )
            return removing('b')()
        })
        expect(document.activeElement).toBe(el('#edit-c'))
    })

    it('uses the given fallback, found after the delete, over the list’s own', async () => {
        mount(`${LIST}<button id="header-add">Add</button>`)
        await removeRow(findRow(document, 'a'), removing('a'))
        await removeRow(findRow(document, 'b'), removing('b'))
        await removeRow(findRow(document, 'c'), removing('c'), () => el('#header-add'))
        expect(document.activeElement).toBe(el('#header-add'))
    })
})

describe('removeRowById', () => {
    it('finds the row by id under the root it is given', async () => {
        mount(LIST)
        await removeRowById(el('section'), 'b', removing('b'))
        expect(document.activeElement).toBe(el('#edit-c'))
    })
})

describe('neighbourFocus', () => {
    it('passes over rows still there but about to leave', async () => {
        mount(LIST)
        const focusNext = neighbourFocus(findRow(document, 'a'), undefined, new Set(['b']))
        await removing('a')()
        expect(await focusNext()).toBe(true)
        expect(document.activeElement).toBe(el('#edit-c'))
    })

    it('does nothing for an element outside any list', async () => {
        mount(`<button id="lone">Lone</button><div data-focus-row="x"></div>`)
        el('#lone').focus()
        expect(await neighbourFocus(el('#lone'))()).toBe(false)
        expect(await neighbourFocus(findRow(document, 'x'))()).toBe(false)
        expect(document.activeElement).toBe(el('#lone'))
    })
})
