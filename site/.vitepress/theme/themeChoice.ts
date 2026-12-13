// The visitor's light or dark choice, kept in their browser. Shared by the header's toggle and
// the script config.ts puts in every page's head, which have to agree on the key and attribute.

export const THEME_STORAGE_KEY = 'two-weeks-site-theme'

export type ThemeChoice = 'light' | 'dark'

const COLOR_SCHEME_META = 'meta[name="color-scheme"]'

/** Inlined in the head, right after the color-scheme meta, so a stored choice applies before the
 *  first paint, not after hydration. With no choice stored, nothing is set and the page follows
 *  the OS. */
export const APPLY_STORED_THEME = `try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t==='light'||t==='dark'){document.documentElement.dataset.theme=t;document.querySelector('${COLOR_SCHEME_META}').content=t}}catch(e){}`

/** A stored value as a choice; anything else means "follow the OS". */
export function themeChoice(stored: string | null): ThemeChoice | null {
    return stored === 'light' || stored === 'dark' ? stored : null
}

/** `null` goes back to following the OS. */
export function applyTheme(choice: ThemeChoice | null) {
    const root = document.documentElement
    if (choice) root.dataset.theme = choice
    else delete root.dataset.theme
    // CSS reads data-theme; the meta only colors the canvas before the stylesheet arrives.
    document.querySelector(COLOR_SCHEME_META)?.setAttribute('content', choice ?? 'light dark')
}
