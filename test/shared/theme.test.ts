// The one rule main (the window and its first frame) and the renderer both use for the
// theme, and the switch that carries main's answer to the page (sc-505).
import { describe, expect, it } from 'vitest'
import { THEMES } from '../../src/models'
import { THEME_ARGUMENT, effectiveTheme, themeArgumentOf } from '../../src/shared/theme'

describe('effectiveTheme', () => {
    it.each(THEMES)('is the user’s %s on either OS setting', (choice) => {
        expect(effectiveTheme(choice, true)).toBe(choice)
        expect(effectiveTheme(choice, false)).toBe(choice)
    })

    it('follows the OS when the user made no choice', () => {
        expect(effectiveTheme(null, true)).toBe('dark')
        expect(effectiveTheme(null, false)).toBe('light')
    })
})

describe('themeArgumentOf', () => {
    it.each(THEMES)('reads back the %s main passes', (theme) => {
        expect(themeArgumentOf(['electron', `${THEME_ARGUMENT}${theme}`])).toBe(theme)
    })

    it.each([[[]], [[`${THEME_ARGUMENT}`]], [[`${THEME_ARGUMENT}sepia`]], [['--other=dark']]])(
        'is null for %j',
        (argv) => {
            expect(themeArgumentOf(argv)).toBeNull()
        },
    )
})
