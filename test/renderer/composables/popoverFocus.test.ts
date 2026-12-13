// A script-shown popover hands focus back to its opener and walks its menu with the arrow keys.
import { afterEach, describe, expect, it } from 'vitest'
import { usePopoverFocus } from '../../../src/composables/popoverFocus'

afterEach(() => document.body.replaceChildren())

function setup() {
    const opener = document.createElement('button')
    const popover = document.createElement('div')
    const items = ['One', 'Two', 'Three'].map((label) => {
        const item = document.createElement('button')
        item.setAttribute('role', 'menuitem')
        item.textContent = label
        return item
    })
    items[1].disabled = true
    popover.append(...items)
    document.body.append(opener, popover)
    const focus = usePopoverFocus(() => popover)
    popover.addEventListener('keydown', focus.onMenuKeydown)
    return { opener, popover, items, focus }
}

const press = (target: HTMLElement, key: string) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))

describe('usePopoverFocus', () => {
    it('hands focus back to the opener when it was left inside', () => {
        const { opener, items, focus } = setup()
        opener.focus()
        focus.rememberOpener()
        items[0].focus()

        focus.restoreFocus()

        expect(document.activeElement).toBe(opener)
    })

    it('leaves focus that the close moved elsewhere, and holds back when not allowed', () => {
        const { opener, items, focus } = setup()
        const elsewhere = document.createElement('input')
        document.body.append(elsewhere)
        opener.focus()
        focus.rememberOpener()
        elsewhere.focus()

        focus.restoreFocus()
        expect(document.activeElement).toBe(elsewhere)

        opener.focus()
        focus.rememberOpener()
        items[0].focus()
        focus.restoreFocus(false)
        expect(document.activeElement).toBe(items[0])
    })

    it('walks the enabled menu items, wrapping, and ignores Left and Right', () => {
        const { items, focus } = setup()
        expect(focus.menuItems()).toEqual([items[0], items[2]])
        items[0].focus()

        press(items[0], 'ArrowDown')
        expect(document.activeElement).toBe(items[2])

        press(items[2], 'ArrowDown')
        expect(document.activeElement).toBe(items[0])

        press(items[0], 'ArrowRight')
        expect(document.activeElement).toBe(items[0])

        press(items[0], 'End')
        expect(document.activeElement).toBe(items[2])
    })
})
