// index.css and index.html can't import themeColors.ts, so this holds their copies to it (sc-504).
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

import { DARK_OVERRIDES, LIGHT_COLORS } from '../../src/shared/themeColors'

const read = (file: string) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf-8')
const css = read('src/index.css')

function tokens(block: string): Record<string, string> {
    const found: Record<string, string> = {}
    for (const [, name, value] of block.matchAll(/--color-([\w-]+):\s*([^;]+);/g))
        if (name && value) found[name] = value.trim()
    return found
}

it("matches index.css's @theme block", () => {
    const block = css.slice(css.indexOf('@theme {'), css.indexOf(":root[data-theme='dark'] {"))
    expect(tokens(block)).toEqual(LIGHT_COLORS)
})

it("matches index.css's dark overrides", () => {
    const start = css.indexOf(":root[data-theme='dark'] {")
    expect(tokens(css.slice(start, css.indexOf('}', start)))).toEqual(DARK_OVERRIDES)
})

it("paints index.html's splash in the page color of each theme", () => {
    const html = read('index.html')
    const backgrounds = [...html.matchAll(/background:\s*(#[0-9a-f]{6})/gi)].map((m) => m[1])
    expect(backgrounds).toEqual([LIGHT_COLORS.page, DARK_OVERRIDES.page, DARK_OVERRIDES.page])
})
