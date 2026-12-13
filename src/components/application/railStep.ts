// TimelineRail's step and drop shapes, in a .ts file since typed lint can't read types from a .vue.
export interface RailStep {
    id: string
    title: string
    date: string
    complete: boolean
    icon: string | null
    color: string | null
}

/** Where a dragged step was dropped: beside `id`, after it or before. */
export interface RailDrop {
    id: string
    after: boolean
}
