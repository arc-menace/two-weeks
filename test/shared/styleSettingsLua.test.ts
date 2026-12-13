// The built-in settings' rules in two-weeks.lua are generated from STYLE_SETTINGS (sc-532);
// templates.settings.test.ts runs the same values through both checks with real pandoc.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { STYLE_SETTINGS, type StyleSetting } from '../../src/shared/styleSettings'
import {
    LUA_RULES_BEGIN,
    LUA_RULES_END,
    styleSettingsLua,
    withStyleSettingsLua,
} from '../../src/shared/styleSettingsLua'

const filter = readFileSync(new URL('../../typst-templates/two-weeks.lua', import.meta.url), 'utf8')

describe('styleSettingsLua', () => {
    it('is what two-weeks.lua holds; run `npm run style-rules` if not', () => {
        expect(withStyleSettingsLua(filter)).toBe(filter)
    })

    it('has one rule per built-in setting, in order', () => {
        const keys = [...styleSettingsLua().matchAll(/^ {2}\{ key = '([^']+)'/gm)].map((m) => m[1])
        expect(keys).toEqual(STYLE_SETTINGS.map((s) => s.key))
    })

    it('quotes a field name Lua reserves, and quotes in text', () => {
        const odd: StyleSetting = {
            key: "it's",
            group: '',
            label: '',
            type: 'length',
            units: { in: 1, pt: 72 },
            hint: 'A back\\slash',
        }
        expect(styleSettingsLua([odd])).toBe(
            [
                LUA_RULES_BEGIN,
                'local RULES = {',
                "  { key = 'it\\'s', type = 'length', must = 'a back\\\\slash', units = { ['in'] = 1, pt = 72 } },",
                '}',
                LUA_RULES_END,
            ].join('\n'),
        )
    })

    it('refuses a filter without the block', () => {
        expect(() => withStyleSettingsLua('-- nothing here')).toThrow('no generated rules block')
    })
})
