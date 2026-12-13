// WCAG contrast math for `#rrggbb` colors, shared by the status icon rule and the theme's contrast test.

/** WCAG relative luminance of a `#rrggbb` color. */
export function relativeLuminance(hex: string): number {
    const channel = (i: number) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

/** WCAG contrast ratio between two `#rrggbb` colors. */
export function contrastRatio(a: string, b: string): number {
    const [la, lb] = [relativeLuminance(a), relativeLuminance(b)]
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}
