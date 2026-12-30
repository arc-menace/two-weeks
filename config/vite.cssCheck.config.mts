// The renderer build twice over for `npm run css:check` (scripts/css-check.ts): `built` is what
// packaging makes, `raw` the same stylesheets before lightningcss minifies and lowers them.
import { defineConfig, type PluginOption } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import renderer from './vite.renderer.config.mjs'

const variant = process.env.TWOWEEKS_CSS_CHECK
const outDir = process.env.TWOWEEKS_CSS_CHECK_OUT
if ((variant !== 'raw' && variant !== 'built') || !outDir)
    throw new Error('Run this config through `npm run css:check`')

const isTailwind = (plugin: PluginOption) =>
    !!plugin &&
    typeof plugin === 'object' &&
    'name' in plugin &&
    plugin.name.startsWith('@tailwindcss/vite')

export default defineConfig((env) => {
    const base = renderer(env)
    const plugins = (base.plugins ?? []).flat(Infinity as 1) as PluginOption[]
    return {
        ...base,
        // As Forge sets it for the packaged renderer
        base: './',
        logLevel: 'error',
        plugins:
            variant === 'built'
                ? plugins
                : // Tailwind runs lightningcss itself in a build unless told not to
                  [
                      ...plugins.filter((plugin) => !isTailwind(plugin)),
                      tailwindcss({ optimize: false }),
                  ],
        build: {
            ...base.build,
            outDir,
            emptyOutDir: true,
            ...(variant === 'raw' ? { minify: false, cssMinify: false, cssTarget: 'esnext' } : {}),
        },
    }
})
