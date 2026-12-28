import { describe, expect, it } from 'vitest'
import {
    CHAT_DEFAULT_HEIGHT,
    clampNavWidth,
    NAV_DEFAULT_WIDTH,
    NAV_MAX_WIDTH,
    NAV_MIN_WIDTH,
    parseResumeLayout,
    steppedPdfScale,
} from '../../../src/composables/resumeLayout'

const DEFAULTS = {
    navWidth: NAV_DEFAULT_WIDTH,
    navCollapsed: false,
    autoRender: true,
    pdfZoom: 'width',
    showChecks: false,
    chatOpen: false,
    chatHeight: CHAT_DEFAULT_HEIGHT,
    proposalSideBySide: false,
}

describe('clampNavWidth', () => {
    it('keeps a width inside the limits, rounded', () => {
        expect(clampNavWidth(300.4)).toBe(300)
    })

    it('pulls a width back to the limits', () => {
        expect(clampNavWidth(10)).toBe(NAV_MIN_WIDTH)
        expect(clampNavWidth(5000)).toBe(NAV_MAX_WIDTH)
    })
})

describe('parseResumeLayout', () => {
    it('gives the defaults with nothing stored', () => {
        expect(parseResumeLayout(null)).toEqual(DEFAULTS)
    })

    it('gives the defaults for a value that is not an object', () => {
        expect(parseResumeLayout(42)).toEqual(DEFAULTS)
    })

    it('clamps a stored width outside the limits', () => {
        expect(parseResumeLayout({ navWidth: 20 }).navWidth).toBe(NAV_MIN_WIDTH)
        expect(parseResumeLayout({ navWidth: 9000 }).navWidth).toBe(NAV_MAX_WIDTH)
    })

    it.each(['wide', null, 'NaN'])('falls back to the default width for %j', (width) => {
        expect(parseResumeLayout({ navWidth: width, autoRender: false })).toEqual({
            ...DEFAULTS,
            autoRender: false,
        })
    })

    it.each(['false', 0, null])('only false turns auto-render off, not %j', (flag) => {
        expect(parseResumeLayout({ autoRender: flag }).autoRender).toBe(true)
    })

    it('falls back to fit width for an unknown zoom', () => {
        expect(parseResumeLayout({ pdfZoom: 'huge' }).pdfZoom).toBe('width')
    })

    it('reads back a saved layout', () => {
        const layout = {
            navWidth: 333,
            navCollapsed: true,
            autoRender: false,
            pdfZoom: 'page',
            showChecks: true,
            chatOpen: true,
            chatHeight: 420,
            proposalSideBySide: true,
        }
        expect(parseResumeLayout(JSON.parse(JSON.stringify(layout)))).toEqual(layout)
    })
})

describe('steppedPdfScale', () => {
    it('steps by 25 points from a step', () => {
        expect(steppedPdfScale(1, 'in')).toBe(1.25)
        expect(steppedPdfScale(1.25, 'out')).toBe(1)
    })

    it('snaps a wheel zoom to the next step either way', () => {
        expect(steppedPdfScale(1.1, 'in')).toBe(1.25)
        expect(steppedPdfScale(1.1, 'out')).toBe(1)
    })

    it('stays between 25% and 400%', () => {
        expect(steppedPdfScale(0.25, 'out')).toBe(0.25)
        expect(steppedPdfScale(4, 'in')).toBe(4)
    })
})
