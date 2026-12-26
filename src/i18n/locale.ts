// Which catalog the app shows, and which locale formats its dates and numbers. Set once per process at startup.
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type Locale } from './messages'

let ui: Locale = DEFAULT_LOCALE
let formats: string = DEFAULT_LOCALE
let systemTag: string | undefined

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
 * Sets the UI language, English unless the user picked one, and formats with the system locale when
 * it speaks that language, so an en-GB system keeps its day-first dates in English.
 */
export function initLocale(system: string | undefined, language: Locale | null = null) {
    systemTag = canonical(system)
    setLanguage(language)
}

/** Moves to another UI language on the system `initLocale` was given. */
export function setLanguage(language: Locale | null) {
    ui = language ?? DEFAULT_LOCALE
    formats = systemTag && languageOf(systemTag) === languageOf(ui) ? systemTag : ui
}

export const isLocale = (value: unknown): value is Locale =>
    (SUPPORTED_LOCALES as readonly unknown[]).includes(value)

/** The catalog's locale, `en` or `es-MX`. */
export const uiLocale = () => ui

/** The BCP 47 tag dates, numbers and sorting use, `en-US`. */
export const formatLocale = () => formats
