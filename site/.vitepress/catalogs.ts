// Every language's catalog at once, for the build and the tests. The theme never imports this: a
// page loads only its own (i18n/index.ts).
import path from 'node:path'
import type { Plugin } from 'vite'
import de from './i18n/de'
import en, { type Catalog } from './i18n/en'
import es from './i18n/es'
import fr from './i18n/fr'
import { LOCALE_CODES, type Locale } from './i18n/locales'

export const CATALOGS: Record<Locale, Catalog> = { en, de, es, fr }

/** Where the browser's build put each catalog, for config.ts to preload. The theme imports them by
 *  language, so VitePress can't tell which one a page needs and would fetch it only once the theme
 *  has run. */
export const catalogFiles: Partial<Record<Locale, string>> = {}

export function findCatalogFiles(): Plugin {
    return {
        name: 'two-weeks:find-catalog-files',
        apply: (_config, { isSsrBuild }) => !isSsrBuild,
        generateBundle(_options, bundle) {
            for (const file of Object.values(bundle)) {
                const source = file.type === 'chunk' ? path.parse(file.facadeModuleId ?? '') : null
                if (source && path.basename(source.dir) === 'i18n')
                    catalogFiles[LOCALE_CODES.find((locale) => locale === source.name)!] =
                        file.fileName
            }
        },
    }
}
