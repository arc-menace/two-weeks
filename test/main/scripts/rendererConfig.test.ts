// A comment above a component's root survived into packaged builds, where Vue then drops the class, style and
// attributes its parent sets: the interview's chat collapsed. Dev builds hide it, so the config is what's pinned.
import path from 'node:path'
import { loadConfigFromFile, type ConfigEnv, type PluginOption } from 'vite'
import { expect, it } from 'vitest'

it('strips template comments from the renderer build, whatever NODE_ENV Vue loaded under', async () => {
    const root = path.resolve(import.meta.dirname, '../../..')
    const loaded = await loadConfigFromFile(
        // Forge's types add fields to ConfigEnv that this config doesn't read.
        { command: 'build', mode: 'production' } as ConfigEnv,
        path.join(root, 'config/vite.renderer.config.mts'),
    )
    const plugins = (loaded!.config.plugins as PluginOption[]).flat() as {
        name: string
        api?: { options: { template?: { compilerOptions?: { comments?: boolean } } } }
    }[]
    const vue = plugins.find((p) => p?.name === 'vite:vue')
    expect(vue?.api?.options.template?.compilerOptions?.comments).toBe(false)
})
