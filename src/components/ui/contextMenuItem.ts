// ContextMenu's item shape, in a .ts file since typed lint can't read types from a .vue.
export interface ContextMenuItem {
    label: string
    disabled?: boolean
    /** Set to show a tick (or room for one), for a setting the item turns on. */
    checked?: boolean
    /** Runs an AI tool: drawn in the AI's cobalt, behind its sparkles. */
    ai?: boolean
    run: () => void
}
