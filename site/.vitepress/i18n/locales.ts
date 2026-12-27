// The site's languages and how a page's address changes between them. No text here: that is each
// language's catalog (en.ts and the files beside it), which only that language's pages load.

export const LOCALES = {
    en: { name: 'English', lang: 'en-US', hreflang: 'en', og: 'en_US' },
    de: { name: 'Deutsch', lang: 'de', hreflang: 'de', og: 'de_DE' },
    // Written for Mexico, but the only Spanish there is, so search engines get it for all of it.
    es: { name: 'Español (México)', lang: 'es-MX', hreflang: 'es', og: 'es_MX' },
    fr: { name: 'Français', lang: 'fr', hreflang: 'fr', og: 'fr_FR' },
} as const

/** Also the language's folder under site/ and the start of its addresses; English has neither. */
export type Locale = keyof typeof LOCALES

/** In the order the language menu lists them. */
export const LOCALE_CODES = Object.keys(LOCALES) as Locale[]
export const TRANSLATIONS = LOCALE_CODES.filter((locale) => locale !== 'en')

/** Legal text, kept in English only: a translation could promise something else. The resume check is
 *  a draft, translated once its text is settled. */
export const ENGLISH_ONLY = ['/privacy', '/license', '/resume-check']

const PREFIX = new RegExp(`^(/?)(${TRANSLATIONS.join('|')})(?:/|$)`)

/** The language of a page, by its url path (`/fr/guide/`) or its path under site/ (`fr/index.md`). */
export function localeOf(path: string): Locale {
    return (PREFIX.exec(path)?.[2] as Locale | undefined) ?? 'en'
}

/** The same path in English: `fr/guide/home.md` to `guide/home.md`. */
export function withoutLocale(path: string): string {
    return path.replace(PREFIX, '$1')
}

/** The clean url of a page from its path under site/, e.g. `guide/home.md` to `/guide/home`. */
export function pageLink(relativePath: string): string {
    return `/${relativePath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '')}`
}

/** Whether an English address, with or without a fragment, has no page in the other languages. */
export function isEnglishOnly(link: string): boolean {
    return ENGLISH_ONLY.includes(link.replace(/[?#].*$/, ''))
}

/** An English address in another language, or unchanged when the page is English only. */
export function localizedLink(link: string, locale: Locale): string {
    return locale === 'en' || isEnglishOnly(link) ? link : `/${locale}${link}`
}

/** Every language's address for a page, by its path under site/. */
export function translationsOf(relativePath: string): { locale: Locale; link: string }[] {
    const english = pageLink(withoutLocale(relativePath))
    const locales = isEnglishOnly(english) ? (['en'] as const) : LOCALE_CODES
    return locales.map((locale) => ({ locale, link: localizedLink(english, locale) }))
}

/** Where the language menu goes from a page: the same page, or the language's home page when it
 *  has no such page. */
export function languageLinks(page: { relativePath: string; isNotFound?: boolean }) {
    const pages = page.isNotFound ? [] : translationsOf(page.relativePath)
    return LOCALE_CODES.map((locale) => ({
        locale,
        ...LOCALES[locale],
        link: pages.find((p) => p.locale === locale)?.link ?? localizedLink('/', locale),
    }))
}
