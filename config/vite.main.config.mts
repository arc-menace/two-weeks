import { defineConfig } from 'vite'
import { builtinModules, createRequire } from 'node:module'
import { SOURCE_MAPS } from './sourceMaps.mjs'

const require = createRequire(import.meta.url)
const pkg = require('../package.json')

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Anything with native bindings (@libsql/client) or provided by the Electron
// runtime must stay out of the bundle and be resolved from node_modules.
// Each entry also gets a subpath matcher so `drizzle-orm/libsql` is external too.
const externals = [
    'electron',
    ...builtinModules,
    ...builtinModules.map((m) => `node:${m}`),
    ...Object.keys(pkg.dependencies ?? {}),
].flatMap((m) => [m, new RegExp(`^${escape(m)}/`)])

// Baked in when the build has them, since a packaged app has no env; unset, nothing is sent (docs/telemetry.md).
const TELEMETRY_KEYS = ['TWOWEEKS_CRASH_KEY', 'TWOWEEKS_USAGE_KEY']
const define = Object.fromEntries(
    TELEMETRY_KEYS.filter((name) => process.env[name]).map((name) => [
        `process.env.${name}`,
        JSON.stringify(process.env[name]),
    ]),
)

// https://vitejs.dev/config
export default defineConfig({
    define,
    build: {
        sourcemap: SOURCE_MAPS,
        rollupOptions: {
            external: externals,
        },
    },
})
