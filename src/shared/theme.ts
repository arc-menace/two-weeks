// The theme the app shows, worked out here for both main (the window and its first frame) and
// the renderer, so the two can't disagree (sc-505).
import { THEMES, type Theme } from '../models/userModels'

/** The user's choice, or the OS's light or dark when they made none. */
export function effectiveTheme(choice: Theme | null, osDark: boolean): Theme {
    return choice ?? (osDark ? 'dark' : 'light')
}

/** The switch main hands a window's preload with the theme it opened in. */
export const THEME_ARGUMENT = '--two-weeks-theme='

/** The theme in a window's command line, or null when it carries none. */
export function themeArgumentOf(argv: readonly string[]): Theme | null {
    const value = argv.find((arg) => arg.startsWith(THEME_ARGUMENT))?.slice(THEME_ARGUMENT.length)
    return THEMES.find((theme) => theme === value) ?? null
}
