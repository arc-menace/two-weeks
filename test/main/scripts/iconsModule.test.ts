// `virtual:icons` is markup inside JSON inside a JS string, so a character that means something to either
// layer has to come back out as it went in.
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { runInThisContext } from 'node:vm'
import { expect, it } from 'vitest'

type IconData = { viewBox: string; body: string }

// By path, not a static import: config/ is its own TS project (tsconfig.tooling.json)
const modulePath = path.resolve(import.meta.dirname, '../../../config/iconsModule.mts')
const { iconsSource } = (await import(pathToFileURL(modulePath).href)) as {
    iconsSource: (icons: Record<string, IconData>) => string
}

/** What importing the module gives: its default export, evaluated as the page would. */
function evaluate(source: string): unknown {
    expect(source.startsWith('export default ')).toBe(true)
    return runInThisContext(`(${source.slice('export default '.length)})`)
}

it.each([
    ['double quotes', '<path fill="currentColor" d="M0 0"/>'],
    ['single quotes', "<path fill='currentColor' d='M0 0'/>"],
    ['backslashes', '<path d="M0 0" data-note="a\\b\\\\c\\"/>'],
    ['an escape-like sequence', '<path data-note="\\n \\u0041 \\\' \\x41"/>'],
    ['line breaks and tabs', '<path\n\td="M0 0"\r\n/>'],
    ['line separators', '<path data-note="\u2028\u2029"/>'],
    ['a template placeholder and a backtick', '<path data-note="${x} `y`"/>'],
])('gives back markup with %s unchanged', (_, body) => {
    const icons = { odd: { viewBox: '0 0 512 512', body } }
    expect(evaluate(iconsSource(icons))).toEqual(icons)
})

it('ships the data as a JSON string, which parses faster than an object literal', () => {
    expect(iconsSource({ a: { viewBox: '0 0 1 1', body: '<path/>' } })).toMatch(
        /^export default JSON\.parse\('.*'\)$/s,
    )
})

it('keeps every icon and its order', () => {
    const icons = Object.fromEntries(
        ['b', 'a', 'c-d'].map((name) => [
            name,
            { viewBox: '0 0 1 1', body: `<path id="${name}"/>` },
        ]),
    )
    const loaded = evaluate(iconsSource(icons)) as Record<string, IconData>
    expect(Object.keys(loaded)).toEqual(['b', 'a', 'c-d'])
    expect(loaded).toEqual(icons)
})
