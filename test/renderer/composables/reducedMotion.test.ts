import { afterEach, describe, expect, it, vi } from 'vitest'

import { prefersReducedMotion, smoothScrollBehavior } from '../../../src/composables/reducedMotion'

// jsdom has no matchMedia, so each test stands in the OS setting.
function stubReduce(reduce: boolean) {
    vi.stubGlobal(
        'matchMedia',
        vi.fn((query: string) => ({
            matches: reduce && query === '(prefers-reduced-motion: reduce)',
        })),
    )
}

afterEach(() => vi.unstubAllGlobals())

describe('reducedMotion', () => {
    it('glides when the OS allows motion', () => {
        stubReduce(false)
        expect(prefersReducedMotion()).toBe(false)
        expect(smoothScrollBehavior()).toBe('smooth')
    })

    it('jumps when the OS asks for reduced motion', () => {
        stubReduce(true)
        expect(prefersReducedMotion()).toBe(true)
        expect(smoothScrollBehavior()).toBe('instant')
    })
})
