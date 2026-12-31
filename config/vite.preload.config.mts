import { defineConfig } from 'vite'
import { builtinModules } from 'node:module'
import { SOURCE_MAPS } from './sourceMaps.mjs'

// https://vitejs.dev/config
export default defineConfig({
    build: {
        sourcemap: SOURCE_MAPS,
        rollupOptions: {
            external: ['electron', ...builtinModules, ...builtinModules.map((m) => `node:${m}`)],
        },
    },
})
