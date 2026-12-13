// TabStrip's edge shape, in a .ts file since typed lint can't read types from a .vue.
/** What sits on the pane's left and right edges. */
export interface EdgeCover {
    /** The shown tab, so the card squares that corner. */
    left: boolean
    right: boolean
    /** Another tab's outline, which the card's rounded corner would cut short. */
    leftOutline: boolean
    rightOutline: boolean
}
