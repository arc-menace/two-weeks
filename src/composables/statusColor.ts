// A palette color is stored once for both themes (shared/applicationStatus), so it is drawn
// through these: index.css's --status-* bounds lift it in dark mode, where the stored shade
// sinks into the cards, and darken a chip's text in light mode, where its tint lowers contrast.
import { iconColorOn } from '../shared/applicationStatus'

/** A status color for a fill, an icon or an outline. Any CSS color, var() included. */
export function statusShade(color: string): string {
    return `oklch(from ${color} max(l, var(--status-lift)) c h)`
}

/** A status color for text on a tint of itself. */
export function statusText(color: string): string {
    return `oklch(from ${color} clamp(var(--status-text-min), l, var(--status-text-max)) c h)`
}

/** The icon on a fill of statusShade(color): ink in dark mode, where every fill is light. */
export function statusIcon(color: string): string {
    return `var(--status-icon, ${iconColorOn(color) ?? '#ffffff'})`
}

/** A folder icon's color: its own, else grey, so an uncolored folder reads as plain. */
export function folderShade(color: string | null | undefined): string {
    return color ? statusShade(color) : 'var(--color-ink-faint)'
}
