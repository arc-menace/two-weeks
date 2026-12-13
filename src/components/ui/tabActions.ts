// What TabArea asks its page to do, in a .ts file since typed lint can't read types from a .vue.
import type { GroupRef, TabPosition } from '../../composables/tabLayout'

export interface TabActions {
    focus(id: string): void
    /** Asks about unsaved edits first. */
    close(id: string): unknown
    /** In order, stopping at the first tab the user stays on. */
    closeMany(ids: string[]): unknown
    /** Both or neither: a layout with a preview tab. */
    pin?(id: string): void
    unpin?(id: string): void
    move(id: string, to: TabPosition): void
    moveGroup(from: GroupRef, pane: number, index: number): void
    createGroup(id: string): void
    unsplit(): void
    /** Adds "Split right" to the tab menu. */
    splitRight?(id: string): void
}
