// SegmentedControl's option shape, in its own file so callers can type their option lists.
export interface SegmentedOption<T> {
    value: T
    label: string
    /** Hover text, for a label that needs more explaining. */
    title?: string
}
