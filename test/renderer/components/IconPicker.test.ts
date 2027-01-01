// The picker lists every vendored icon but builds only the cells near its scroll position. The
// keyboard still walks the whole list, and the chosen icon is the grid's Tab stop wherever it is.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import IconPicker from '../../../src/components/ui/IconPicker.vue'
import { ICON_NAMES } from '../../../src/composables/icons'
import { openPopover } from '../helpers/popover'

const COLUMNS = 6
const LAST = ICON_NAMES[ICON_NAMES.length - 1]

let wrapper: VueWrapper

afterEach(() => wrapper.unmount())

async function openPicker(modelValue: string | null = null) {
    wrapper = mount(IconPicker, { props: { modelValue }, attachTo: document.body })
    await openPopover(wrapper.get('[popover]').element)
}

const grid = () => wrapper.get('.grid')
const cells = () => grid().findAll('button')
const names = () => cells().map((c) => c.attributes('aria-label'))
const focusedName = () => document.activeElement?.getAttribute('aria-label')

/** Presses `key` on the focused cell and waits for the cell it moves to. */
async function press(key: string) {
    document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    )
    await nextTick()
}

async function scrollTo(top: number) {
    grid().element.scrollTop = top
    await grid().trigger('scroll')
}

describe('what is built', () => {
    it('builds the first rows only, with a row track for every icon', async () => {
        await openPicker()
        expect(names().slice(0, 3)).toEqual(['No icon', ICON_NAMES[0], ICON_NAMES[1]])
        expect(cells().length).toBeLessThan(120)
        const rows = Math.ceil((ICON_NAMES.length + 1) / COLUMNS)
        expect(grid().attributes('style')).toContain(`repeat(${rows},`)
    })

    it('builds the rows scrolled to, in place of the ones left behind', async () => {
        await openPicker()
        await scrollTo(1_000_000)
        expect(names().at(-1)).toBe(LAST)
        expect(names()).not.toContain(ICON_NAMES[0])
        expect(cells().length).toBeLessThan(120)
    })

    it('places each cell by its number, so a gap in what is built moves nothing', async () => {
        await openPicker(LAST)
        const last = cells().at(-1)!.element as HTMLElement
        const index = ICON_NAMES.length
        expect(last.style.gridRow).toBe(String(Math.floor(index / COLUMNS) + 1))
        expect(last.style.gridColumn).toBe(String((index % COLUMNS) + 1))
    })

    it('builds only the matches of a search', async () => {
        await openPicker()
        await wrapper.get('input').setValue(LAST)
        expect(names()).toEqual(['No icon', ...ICON_NAMES.filter((n) => n.includes(LAST))])
    })
})

// covers A11Y-7
describe('the Tab stop', () => {
    const tabStops = () =>
        cells()
            .filter((c) => c.attributes('tabindex') === '0')
            .map((c) => c.attributes('aria-label'))

    it('is "No icon" when nothing is chosen', async () => {
        await openPicker()
        expect(tabStops()).toEqual(['No icon'])
    })

    it('is the chosen icon, built even when its row is far out of view', async () => {
        await openPicker(LAST)
        expect(tabStops()).toEqual([LAST])
        expect(cells().at(-1)!.attributes('aria-pressed')).toBe('true')
    })

    it('stays the chosen icon when the grid is scrolled away from it', async () => {
        await openPicker(ICON_NAMES[0])
        await scrollTo(1_000_000)
        expect(tabStops()).toEqual([ICON_NAMES[0]])
    })

    it('falls back to "No icon" when the search hides the chosen one', async () => {
        await openPicker(ICON_NAMES[0])
        await wrapper.get('input').setValue(LAST)
        expect(tabStops()).toEqual(['No icon'])
    })
})

// covers A11Y-7
describe('the keyboard', () => {
    async function openFocused() {
        await openPicker()
        cells()[0].element.focus()
    }

    it('walks cells with Left and Right, and rows with Up and Down', async () => {
        await openFocused()
        await press('ArrowRight')
        expect(focusedName()).toBe(ICON_NAMES[0])
        await press('ArrowDown')
        expect(focusedName()).toBe(ICON_NAMES[COLUMNS])
        await press('ArrowLeft')
        expect(focusedName()).toBe(ICON_NAMES[COLUMNS - 1])
        await press('ArrowUp')
        expect(focusedName()).toBe('No icon')
    })

    it('stops at the ends rather than wrapping', async () => {
        await openFocused()
        await press('ArrowLeft')
        await press('ArrowUp')
        expect(focusedName()).toBe('No icon')
        await press('End')
        await press('ArrowRight')
        await press('ArrowDown')
        expect(focusedName()).toBe(LAST)
    })

    it('reaches the last icon with End and the first cell with Home, from rows not yet built', async () => {
        await openFocused()
        expect(names()).not.toContain(LAST)
        await press('End')
        expect(focusedName()).toBe(LAST)
        await press('Home')
        expect(focusedName()).toBe('No icon')
    })

    it('keeps the focused cell built while the grid scrolls away from it', async () => {
        await openFocused()
        await press('ArrowRight')
        await scrollTo(1_000_000)
        expect(focusedName()).toBe(ICON_NAMES[0])
        await press('ArrowRight')
        expect(focusedName()).toBe(ICON_NAMES[1])
    })

    it('moves on from a cell whose removal takes the focus with it', async () => {
        await openFocused()
        await press('ArrowRight')
        await scrollTo(1_000_000)
        const left = document.activeElement as HTMLElement
        const pressed = press('ArrowRight')
        // The browser fires focusout as it removes the cell, before the next one is built; jsdom doesn't.
        left.blur()
        await pressed
        expect(focusedName()).toBe(ICON_NAMES[1])
    })

    it('keeps the focused cell built while another window has the focus', async () => {
        await openFocused()
        await press('ArrowRight')
        await scrollTo(1_000_000)
        document.activeElement!.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
        await nextTick()
        expect(focusedName()).toBe(ICON_NAMES[0])
    })

    it('walks down past the rows first built', async () => {
        await openFocused()
        for (let row = 0; row < 40; row++) await press('ArrowDown')
        expect(focusedName()).toBe(ICON_NAMES[40 * COLUMNS - 1])
    })
})

describe('choosing', () => {
    it('emits the icon clicked, and null for "No icon"', async () => {
        await openPicker()
        await cells()[1].trigger('click')
        await cells()[0].trigger('click')
        expect(wrapper.emitted('update:modelValue')).toEqual([[ICON_NAMES[0]], [null]])
    })
})
