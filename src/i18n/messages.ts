// The message catalog both processes read. See docs/i18n.md.
import en from './en.json'

export const DEFAULT_LOCALE = 'en'
// A translation adds its catalog here and its code to this list (docs/i18n.md).
export const SUPPORTED_LOCALES = ['en'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]

type Catalog = typeof en
type Tree = { [key: string]: string | Tree }

const english: Catalog = en

export const messages: Record<Locale, Catalog> = { en: english }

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
