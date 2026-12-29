// SelectField's option shape, in its own file so callers can type their option lists.
import type { Component } from 'vue'

export interface SelectOption {
    value: string
    label: string
    /** Draws the label in this family, as a preview of it. */
    font?: string
    /** Before the label, and in its place in an `iconOnly` field. */
    icon?: Component
    /** An icon at the row's end, with hover text saying what it marks. */
    badge?: { icon: Component; title: string }
}
