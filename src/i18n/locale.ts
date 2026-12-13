// Which catalog the app shows, and which locale formats its dates and numbers. Set once per process at startup.
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type Locale } from './messages'

let ui: Locale = DEFAULT_LOCALE
let formats: string = DEFAULT_LOCALE

const languageOf = (tag: string) => tag.split(/[-_]/)[0]!.toLowerCase()

// The OS can report tags Intl rejects (`C`, `en_US.UTF-8`), which then mean "no preference"
function canonical(system: string | undefined) {
    try {
        return system ? Intl.getCanonicalLocales(system.replace('_', '-'))[0] : undefined
    } catch {
        return undefined
    }
}

/**
 * Picks the UI language from the system's, falling back to English, and formats with the system
 * locale when it speaks that language, so an en-GB system keeps its day-first dates in English.
 */
export function initLocale(system: string | undefined) {
    const tag = canonical(system)
    ui = SUPPORTED_LOCALES.find((l) => tag && languageOf(tag) === languageOf(l)) ?? DEFAULT_LOCALE
    formats = tag && languageOf(tag) === languageOf(ui) ? tag : ui
}

/** The catalog's locale, `en`. */
export const uiLocale = () => ui

/** The BCP 47 tag dates, numbers and sorting use, `en-US`. */
export const formatLocale = () => formats
