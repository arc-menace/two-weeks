// The renderer's one translation, loaded at startup. Main and the tests register all of them (translations.ts).
import { DEFAULT_LOCALE, registerTranslations, type Locale, type Translation } from './messages'

type Translated = Exclude<Locale, typeof DEFAULT_LOCALE>
type CatalogLoader = () => Promise<{ default: Translation }>

/** One chunk per language, so the entry bundle carries only English. */
export const CATALOG_LOADERS: Record<Translated, CatalogLoader> = {
    de: () => import('./de.json'),
    'es-MX': () => import('./es-MX.json'),
    fr: () => import('./fr.json'),
}

// A local file loads in milliseconds, and the window shows nothing until the app mounts
const LOAD_TIMEOUT_MS = 5000

/**
 * Registers `locale`'s catalog. False means show English: no such language, or its catalog failed or
 * didn't load in time. A late catalog is dropped, since text already drawn would stay English beside it.
 */
export async function loadTranslation(
    locale: string,
    loaders: Partial<Record<string, CatalogLoader>> = CATALOG_LOADERS,
    timeoutMs = LOAD_TIMEOUT_MS,
): Promise<boolean> {
    if (locale === DEFAULT_LOCALE) return true
    const load = Object.hasOwn(loaders, locale) ? loaders[locale] : undefined
    if (!load) return false
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
        const catalog = await Promise.race([
            load().then((module) => module.default),
            new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), timeoutMs))),
        ])
        if (!catalog) {
            console.warn('[i18n] translation timed out, showing English')
            return false
        }
        registerTranslations({ [locale as Translated]: catalog })
        return true
    } catch (err) {
        console.warn('[i18n] translation failed to load, showing English:', err)
        return false
    } finally {
        clearTimeout(timer)
    }
}
