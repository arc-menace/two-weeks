// Arrow-key moves for a row of options that is one Tab stop (tabs, radio groups,
// swatches), so the kit's widgets share one keyboard model instead of each its own.
import { computed } from 'vue'

/** Left/Right only for tabs, which leave Up/Down to scroll the page; both for radio groups. */
export type RovingAxis = 'horizontal' | 'both'

/** Where an arrow, Home or End key moves from `index` among `count`, wrapping; null for any other key. */
export function rovingIndex(
    key: string,
    index: number,
    count: number,
    axis: RovingAxis = 'both',
): number | null {
    if (count <= 0) return null
    const back = key === 'ArrowLeft' || (axis === 'both' && key === 'ArrowUp')
    const forward = key === 'ArrowRight' || (axis === 'both' && key === 'ArrowDown')
    if (back) return (index - 1 + count) % count
    if (forward) return (index + 1) % count
    if (key === 'Home') return 0
    if (key === 'End') return count - 1
    return null
}

/** Focuses the option a key points at and returns its index; null when the key isn't a move.
 *  The options default to the focused one's siblings, read from the DOM since v-for ref arrays aren't in order. */
export function moveRovingFocus(
    event: KeyboardEvent,
    { axis = 'both', options }: { axis?: RovingAxis; options?: readonly HTMLElement[] } = {},
): number | null {
    if (event.altKey || event.ctrlKey || event.metaKey) return null
    const current = event.currentTarget as HTMLElement
    const list = options ?? ([...(current.parentElement?.children ?? [])] as HTMLElement[])
    const next = rovingIndex(event.key, Math.max(list.indexOf(current), 0), list.length, axis)
    if (next === null) return null
    event.preventDefault()
    list[next]?.focus()
    return next
}

/**
 * A radio group's roving focus over `values`: `tabStop` is the checked option's index (the first's
 * when none is), and `onKey` moves the check with the focus. Each option is one of the group's children.
 */
export function useRovingRadio<V>(
    values: () => readonly V[],
    checked: () => V,
    check: (value: V) => void,
) {
    const tabStop = computed(() => Math.max(0, values().indexOf(checked())))

    function onKey(event: KeyboardEvent) {
        const next = moveRovingFocus(event)
        if (next !== null && next < values().length) check(values()[next])
    }

    return { tabStop, onKey }
}
