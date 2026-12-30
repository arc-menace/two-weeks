// Which layout the applications page shows, kept per machine.
import type { Ref } from 'vue'
import { persisted } from './persisted'

export type ApplicationsView = 'list' | 'board'

/** Anything but a stored "board" is the list, the layout from before there was a choice. */
export function applicationsView(): Ref<ApplicationsView> {
    return persisted('applicationsView', (stored) => (stored === 'board' ? 'board' : 'list'))
}

/** The board's zoom levels. Below 100% is for seeing more columns on a small screen. */
export const BOARD_ZOOMS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25] as const

/** The level `by` steps from `zoom`, stopping at either end. */
export function stepBoardZoom(zoom: number, by: 1 | -1): number {
    const at = BOARD_ZOOMS.findIndex((level) => level === zoom)
    // Not a level (nothing writes one): start from 100%.
    const from = at === -1 ? BOARD_ZOOMS.indexOf(1) : at
    return BOARD_ZOOMS[Math.min(Math.max(from + by, 0), BOARD_ZOOMS.length - 1)]
}

/** Kept per machine, since it suits the screen. Anything stored that isn't a level is 100%. */
export function boardZoom(): Ref<number> {
    return persisted('applicationBoardZoom', (stored) =>
        BOARD_ZOOMS.some((level) => level === stored) ? (stored as number) : 1,
    )
}

/** Whether a card dropped on a column gets its event without the dialog that sets one up. */
export function boardQuickDrop(): Ref<boolean> {
    return persisted('applicationBoardQuickDrop', (stored) => stored === true)
}

/**
 * The board's columns as the user arranged them, as status keys. Per machine and the board's
 * own: the status options keep their order for the checklist, Settings and every other machine.
 */
export function boardColumnOrder(): Ref<string[]> {
    return persisted('applicationBoardColumns', (stored) =>
        Array.isArray(stored) ? stored.filter((key) => typeof key === 'string') : [],
    )
}
