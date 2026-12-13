// `npm run style-rules` after changing STYLE_SETTINGS, or styleSettingsLua.test.ts fails (sc-532).
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { withStyleSettingsLua } from '../src/shared/styleSettingsLua'

const FILTER = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    'typst-templates',
    'two-weeks.lua',
)
const before = readFileSync(FILTER, 'utf8')
const after = withStyleSettingsLua(before)
if (after === before) console.log('two-weeks.lua is up to date')
else {
    writeFileSync(FILTER, after)
    console.log('two-weeks.lua rules rewritten')
}
