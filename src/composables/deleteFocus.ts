// After a delete, focus goes to the row that took the deleted one's place, else the one before it,
// else the list's add button, so a keyboard user carries on in the list instead of at <main>
// (focusRescue, the net for everything else). Lists opt in by attribute rather than by ref, so a
// row component can hand focus on without its parent: `data-focus-list` on an element that
// outlives the rows and holds the add button, `data-focus-row="<id>"` on each row,
// and `data-focus-fallback` on the add button. An add button that can move out of its list (pros and
// cons put theirs in the header once empty) names itself, `data-focus-fallback="<name>"`, for the
// caller's `fallback` to find; a list that's found from outside it names itself too.
import { nextTick, watch, type WatchSource } from 'vue'

type Focusable = HTMLElement | null | undefined

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

/** The nearest list around `el`, not counting `el` itself, so a row can hold a list of its own. */
function listOf(el: Element): Element | null {
    return el.parentElement?.closest('[data-focus-list]') ?? null
}

function rowsOf(list: Element): Element[] {
    return [...list.querySelectorAll('[data-focus-row]')].filter((row) => listOf(row) === list)
}

const rowId = (row: Element) => row.getAttribute('data-focus-row') ?? ''

/** Focuses `el` if it can take focus: disabled or hidden ones can't. */
function tryFocus(el: Element): boolean {
    if (!(el instanceof HTMLElement) || el.matches(':disabled')) return false
    el.focus()
    return document.activeElement === el
}

/** Focuses the row, or else its first control that takes focus. */
export function focusRow(row: Element): boolean {
    if (row.matches(FOCUSABLE)) return tryFocus(row)
    const own = (el: Element) => el.closest('[data-focus-row]') === row
    return [...row.querySelectorAll(FOCUSABLE)].filter(own).some(tryFocus)
}

/** The row with `id` under `root`, for a delete started outside the row's own component. */
export function findRow(root: ParentNode | null | undefined, id: string): Element | null {
    return root?.querySelector(`[data-focus-row="${CSS.escape(id)}"]`) ?? null
}

/**
 * Notes where the row holding `from` sits. The returned function, called once the row is gone,
 * waits for the render and focuses its neighbour, else `fallback` (or the list's own fallback).
 * True when something took focus; a `from` outside any list leaves focus to focusRescue.
 * `leaving` names rows that will go too but may still be there by then; focus passes over them.
 */
export function neighbourFocus(
    from: Element | null | undefined,
    fallback?: () => Focusable,
    leaving?: ReadonlySet<string>,
): () => Promise<boolean> {
    const row = from?.closest('[data-focus-row]')
    const list = row && listOf(row)
    if (!row || !list) return () => Promise.resolve(false)
    // By position rather than by element, as a neighbour can re-render (two job cards merging).
    const all = rowsOf(list)
    const before = new Set(all.slice(0, all.indexOf(row)).map(rowId))
    return async () => {
        await nextTick()
        const rows = rowsOf(list).filter((r) => r !== row && !leaving?.has(rowId(r)))
        // Counted now, as a row before it can go with it (a folder a search empties).
        const index = rows.filter((r) => before.has(rowId(r))).length
        const order = [...rows.slice(index), ...rows.slice(0, index).reverse()]
        if (order.some(focusRow)) return true
        const own = [...list.querySelectorAll('[data-focus-fallback]')].find(
            (el) => listOf(el) === list,
        )
        const target = fallback?.() ?? own
        return target ? tryFocus(target) : false
    }
}

/** `removeRow` for the row with `id` under `root`, for a component that renders the rows itself. */
export function removeRowById(
    root: ParentNode | null | undefined,
    id: string,
    remove: () => Promise<boolean>,
    fallback?: () => Focusable,
): Promise<boolean> {
    return removeRow(findRow(root, id), remove, fallback)
}

/** Runs `remove`; when it succeeds, focuses the neighbour of the row holding `from`. */
export async function removeRow(
    from: Element | null | undefined,
    remove: () => Promise<boolean>,
    fallback?: () => Focusable,
): Promise<boolean> {
    const focusNext = neighbourFocus(from, fallback)
    const ok = await remove()
    if (ok) await focusNext()
    return ok
}

/**
 * Keeps focus on a row that `order` moves: the browser drops it when an element is moved in the DOM,
 * and focusRescue only sees elements that left. Call in the setup of what renders the rows.
 */
export function keepFocusOnMove(order: WatchSource<unknown>[]) {
    // Before the render, while the row still has its focus.
    watch(order, async () => {
        const focused = document.activeElement
        await nextTick()
        if (document.activeElement !== document.body || !focused?.isConnected) return
        if (focused instanceof HTMLElement) focused.focus()
    })
}
