// `virtual:icons`: every SVG in src/assets/icons as one module of { name: { viewBox, body } }.
// One module rather than an eager glob of ?component imports: in dev each glob entry is its own
// request, and ~2,000 of them held the hidden window back ~40s on every start.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type { Plugin } from 'vite'

const ID = 'virtual:icons'
const RESOLVED = '\0' + ID

export type IconData = { viewBox: string; body: string }

/** Reads one vendored SVG. Throws on anything but a bare <svg viewBox> root, so no attribute
 *  the runtime component doesn't reproduce is dropped silently. */
export function parseIcon(file: string, svg: string): IconData {
    const match = /^\s*<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/.exec(svg)
    if (!match) throw new Error(`${file}: not a single <svg> element`)
    const attrs = [...match[1]!.matchAll(/([\w:-]+)="([^"]*)"/g)]
    const extra = attrs
        .map(([, name]) => name)
        .filter((name) => name !== 'xmlns' && name !== 'viewBox')
    if (extra.length)
        throw new Error(`${file}: root <svg> has ${extra.join(', ')}, only viewBox is kept`)
    const viewBox = attrs.find(([, name]) => name === 'viewBox')?.[2]
    if (!viewBox) throw new Error(`${file}: root <svg> has no viewBox`)
    // The license comment is the same in every file; the README and notices carry it
    const body = match[2]!.replace(/<!--[\s\S]*?-->/g, '').trim()
    return { viewBox, body }
}

/** The module's source. JSON.parse of a string, which V8 reads faster than the same data as an object literal. */
export function iconsSource(icons: Record<string, IconData>): string {
    // Single-quoted, so the markup's many double quotes need only JSON's own escape
    const json = JSON.stringify(icons).replace(/[\\']/g, '\\$&')
    return `export default JSON.parse('${json}')`
}

export function iconsModule(dir: string): Plugin {
    const folder = path.resolve(dir)
    return {
        name: 'two-weeks:icons',
        resolveId: (id) => (id === ID ? RESOLVED : undefined),
        load(id) {
            if (id !== RESOLVED) return
            const icons: Record<string, IconData> = {}
            for (const file of readdirSync(folder)
                .filter((f) => f.endsWith('.svg'))
                .sort()) {
                const full = path.join(folder, file)
                this.addWatchFile(full)
                icons[file.slice(0, -'.svg'.length)] = parseIcon(file, readFileSync(full, 'utf8'))
            }
            return iconsSource(icons)
        },
        configureServer(server) {
            // addWatchFile covers edits; an added or removed file changes the set itself
            const onSetChange = (file: string) => {
                if (path.dirname(path.resolve(file)) !== folder || !file.endsWith('.svg')) return
                const graph = server.environments.client.moduleGraph
                const mod = graph.getModuleById(RESOLVED)
                if (!mod) return
                graph.invalidateModule(mod)
                server.ws.send({ type: 'full-reload' })
            }
            server.watcher.on('add', onSetChange)
            server.watcher.on('unlink', onSetChange)
        },
    }
}
