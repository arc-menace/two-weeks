// The UI languages the user can pick, and the channel that carries the pick to a page as it starts.
import type { Locale } from '../i18n'

/** Each named in itself, not translated, so a reader can find their own whatever the app shows. */
export const LANGUAGES: readonly { value: Locale; label: string }[] = [
    { value: 'en', label: 'English' },
    { value: 'de', label: 'Deutsch' },
    { value: 'es-MX', label: 'Español (México)' },
    { value: 'fr', label: 'Français' },
]

/**
 * Asked synchronously by the preload, since the page words its first frame. Not a window argument
 * like the theme: those are fixed when the window opens, and a pick reloads the page in the same one.
 */
export const LANGUAGE_CHANNEL = 'app:startupLanguage'
