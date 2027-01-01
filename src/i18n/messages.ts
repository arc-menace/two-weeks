// The message catalogs both processes read. See docs/i18n.md.
import en from './en.json'

export const DEFAULT_LOCALE = 'en'
// A translation adds its catalog to translations.ts and loadTranslation.ts, and its code here (docs/i18n.md).
export const SUPPORTED_LOCALES = ['en', 'de', 'es-MX', 'fr'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]

type Catalog = typeof en
type Tree = { [key: string]: string | Tree }

const english: Catalog = en

/** A translation's catalog. A message it lacks shows in English, so new English text can land first. */
export type Translation<T = Catalog> = {
    [K in keyof T]?: T[K] extends string ? string : Translation<T[K]>
}

export const messages: { en: Catalog } & Partial<Record<Locale, Translation>> = { en: english }

/** Adds translations. Apart from this module, since the site bundles it and needs only English. */
export function registerTranslations(
    translations: Partial<Record<Exclude<Locale, 'en'>, Translation>>,
) {
    Object.assign(messages, translations)
}

/**
 * Plural rules for languages whose choices don't split where English's do ("0 jobs", "1 job").
 * `choices` is how many the message has.
 */
export const pluralRules: Partial<Record<Locale, (count: number, choices: number) => number>> = {
    // French counts 0 as singular. A message with a third choice words zero itself, as in English.
    fr: (count, choices) =>
        choices === 2 ? (Math.abs(count) >= 2 ? 1 : 0) : Math.min(Math.abs(count), choices - 1),
}

type Leaves<T, Prefix extends string = ''> = {
    [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : Leaves<T[K], `${Prefix}${K}.`>
}[keyof T & string]

/** Every key in the catalog, dotted: `common.save`, `errors.common.channelFailed`. */
export type MessageKey = Leaves<Catalog>

/** Values for a message's `{name}` placeholders. Format numbers and dates first (format.ts). */
export type MessageParams = Record<string, string | number>

/** Text that crosses IPC or leaves a module untranslated, for the side that shows it to translate. */
export type Message = { key: MessageKey; params?: MessageParams; plural?: number }

export function hasMessage(key: string): key is MessageKey {
    let node: string | Tree | undefined = english
    for (const part of key.split('.')) {
        if (typeof node !== 'object') return false
        node = node[part]
    }
    return typeof node === 'string'
}
