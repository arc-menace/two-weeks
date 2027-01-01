/** The site's folder for each language, and the app's code for it. */
export const LANGUAGES = { en: 'en', de: 'de', es: 'es-MX', fr: 'fr' } as const
export type SiteLanguage = keyof typeof LANGUAGES

export type Options = { language: SiteLanguage; theme: 'light' | 'dark' }
