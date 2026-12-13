import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

const here = (relative: string) => fileURLToPath(new URL(relative, import.meta.url))

/** The app's company lookup sources, which the home page's demo bundles as they are. */
export const APP_SOURCE_DIRS = [here('../../src/main/company'), here('../../src/shared')]

/** Packages the app's sources import. They sit outside site/, where only the root's
 *  node_modules would be searched, and the site's CI installs none there. */
export const APP_SOURCE_PACKAGES = ['tldts']

// Without its extension, as the sources import it.
const APP_REQUEST = here('../../src/main/company/request')
const BROWSER_REQUEST = here('./theme/demo/browserRequest.ts')

/** Swaps the app's request layer (User-Agent, body caps, HTML reads) for the browser's, so the
 *  demo runs the app's own matching rules. Matched by resolved path: other './request' imports
 *  are left alone. */
export function browserLookupRequests(): Plugin {
    return {
        name: 'two-weeks:browser-lookup-requests',
        enforce: 'pre',
        resolveId(source, importer) {
            if (!importer || !source.startsWith('.')) return null
            const target = path.resolve(path.dirname(importer.split('?')[0]!), source)
            return path.relative(target, APP_REQUEST) === '' ? BROWSER_REQUEST : null
        },
    }
}
