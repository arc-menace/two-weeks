// Focus for a native popover shown from script: it has no invoker, so the browser neither hands
// focus back on close nor walks a menu inside it. AnchoredPopover and ContextMenu share this.
import { rovingIndex } from './rovingFocus'

const MENU_ITEM = '[role^="menuitem"]:not(:disabled)'

/** Whether a popover inside `root` is open, so an Escape is that one's to take. */
export function hasOpenPopover(root: Element | null | undefined): boolean {
    try {
        return !!root?.querySelector(':popover-open')
    } catch {
        // No popover support (jsdom): none can be open.
        return false
    }
}

/** `popover` is the popover element; call `rememberOpener` as it opens and `restoreFocus` once it has closed. */
export function usePopoverFocus(popover: () => HTMLElement | null | undefined) {
    let opener: HTMLElement | null = null

    function rememberOpener() {
        const active = document.activeElement
        opener = active instanceof HTMLElement && active !== document.body ? active : null
    }

    /** Back to the opener, unless `allowed` is false or the close moved focus somewhere of its own. */
    function restoreFocus(allowed = true) {
        const active = document.activeElement
        const lost = !active || active === document.body || !!popover()?.contains(active)
        if (allowed && lost && opener?.isConnected) opener.focus({ preventScroll: true })
        opener = null
    }

    function menuItems() {
        return [...(popover()?.querySelectorAll<HTMLElement>(MENU_ITEM) ?? [])]
    }

    /** Up and Down walk the menu's items, wrapping; Home and End jump to its ends. */
    function onMenuKeydown(event: KeyboardEvent) {
        const items = menuItems()
        const at = items.indexOf(event.target as HTMLElement)
        if (at === -1 || event.key === 'ArrowLeft' || event.key === 'ArrowRight') return
        const next = rovingIndex(event.key, at, items.length)
        if (next === null) return
        event.preventDefault()
        items[next]?.focus()
    }

    return { rememberOpener, restoreFocus, menuItems, onMenuKeydown }
}
