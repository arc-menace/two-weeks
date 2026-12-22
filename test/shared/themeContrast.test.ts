// Pins the WCAG AA pairings the theme tokens promise (sc-189), so a retuned color can't slip under them unseen.
import { describe, expect, it } from 'vitest'

import { contrastRatio as contrast } from '../../src/shared/contrast'
import { THEME_COLORS, type ThemeColor } from '../../src/shared/themeColors'

const WHITE = '#ffffff'

/** `fg` at `alpha` over `bg`, as `bg-danger/10` composites. */
function tint(fg: string, bg: string, alpha: number): string {
    const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16)
    return `#${[1, 3, 5]
        .map((i) => Math.round(channel(fg, i) * alpha + channel(bg, i) * (1 - alpha)))
        .map((c) => c.toString(16).padStart(2, '0'))
        .join('')}`
}

const TEXT: ThemeColor[] = ['ink', 'ink-soft', 'ink-faint', 'brand-500', 'brand-600', 'brand-700']

describe.each(['light', 'dark'] as const)('%s theme', (theme) => {
    const t = THEME_COLORS[theme]

    it('holds white button labels at 4.5:1 on primary and danger-fill', () => {
        expect(contrast(WHITE, t.primary)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(WHITE, t['danger-fill'])).toBeGreaterThanOrEqual(4.5)
    })

    // sc-690: danger text also sits on its own 10% tint (a diff's removed text) on any of these.
    // Dark mode's tint in a modal only needs 4:1: a red light enough for 4.5:1 there reads pink.
    it.each(['paper', 'surface', 'card', 'raised'] as const)(
        'holds danger text at 4.5:1 on %s and on its own tint there',
        (bg) => {
            expect(contrast(t.danger, t[bg]), bg).toBeGreaterThanOrEqual(4.5)
            expect(
                contrast(t.danger, tint(t.danger, t[bg], 0.1)),
                `tint on ${bg}`,
            ).toBeGreaterThanOrEqual(theme === 'dark' && bg === 'raised' ? 4 : 4.5)
        },
    )

    it.each(['paper', 'surface', 'card', 'raised'] as const)(
        'holds text tokens at 4.5:1 on %s',
        (bg) => {
            for (const fg of TEXT)
                expect(contrast(t[fg], t[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
        },
    )

    it('holds ai-on labels at 4.5:1 on the ai fill and its hover', () => {
        for (const bg of ['ai', 'ai-hover'] as const)
            expect(contrast(t['ai-on'], t[bg]), bg).toBeGreaterThanOrEqual(4.5)
    })

    it("holds the build tag's word at 4.5:1 on its fill", () => {
        expect(contrast(t['beta-on'], t.beta)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(t['dev-on'], t.dev)).toBeGreaterThanOrEqual(4.5)
    })

    it.each(['paper', 'surface', 'card', 'raised', 'ai-50', 'ai-100'] as const)(
        'holds ai-text at 4.5:1 on %s',
        (bg) => {
            expect(contrast(t['ai-text'], t[bg])).toBeGreaterThanOrEqual(4.5)
        },
    )

    it('holds brand text at 4.5:1 on the brand-50 tint', () => {
        for (const fg of ['brand-500', 'brand-600', 'brand-700'] as const)
            expect(contrast(t[fg], t['brand-50']), fg).toBeGreaterThanOrEqual(4.5)
    })
})
