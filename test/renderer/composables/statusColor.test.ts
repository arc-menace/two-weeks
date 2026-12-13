import { describe, expect, it } from 'vitest'

import { statusIcon, statusShade, statusText } from '../../../src/composables/statusColor'

describe('statusColor', () => {
    it('bounds a shade below by the theme lift', () => {
        expect(statusShade('#2b72e5')).toBe('oklch(from #2b72e5 max(l, var(--status-lift)) c h)')
    })

    it('bounds text by its own floor and cap', () => {
        expect(statusText('#2b72e5')).toBe(
            'oklch(from #2b72e5 clamp(var(--status-text-min), l, var(--status-text-max)) c h)',
        )
    })

    it('wraps a token as well as a hex', () => {
        expect(statusShade('var(--color-brand-600)')).toContain('from var(--color-brand-600)')
    })

    it('uses the dark theme icon override, else the light-mode pick', () => {
        expect(statusIcon('#2b72e5')).toBe('var(--status-icon, #ffffff)')
        expect(statusIcon('#f59e0b')).toBe('var(--status-icon, #1c2422)')
    })

    it('falls back to white for a value that is not a hex', () => {
        expect(statusIcon('var(--color-ink-soft)')).toBe('var(--status-icon, #ffffff)')
    })
})
