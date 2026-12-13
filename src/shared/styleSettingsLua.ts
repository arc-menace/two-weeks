// The built-in checks as Lua, so the form and two-weeks.lua check from one list (sc-532).
import { STYLE_SETTINGS, settingMustBe, type StyleSetting } from './styleSettings'

export const LUA_RULES_BEGIN = '-- BEGIN generated from STYLE_SETTINGS by `npm run style-rules`'
export const LUA_RULES_END = '-- END generated'

type LuaValue = string | number | readonly LuaValue[] | { readonly [key: string]: LuaValue }

// Lua's reserved words, which can't be a bare field name (`in`, a margin unit, is one).
const KEYWORDS = new Set(
    'and break do else elseif end false for function goto if in local nil not or repeat return then true until while'.split(
        ' ',
    ),
)
const bareName = (key: string) => /^[a-z_][a-z0-9_]*$/i.test(key) && !KEYWORDS.has(key)

function lua(value: LuaValue): string {
    if (typeof value === 'number') return String(value)
    if (typeof value === 'string') return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
    if (Array.isArray(value)) return `{ ${value.map(lua).join(', ')} }`
    const fields = Object.entries(value).map(
        ([k, v]) => `${bareName(k) ? k : `[${lua(k)}]`} = ${lua(v)}`,
    )
    return `{ ${fields.join(', ')} }`
}

/** What two-weeks.lua needs to check one setting; typst's spelling of a value stays in the filter. */
function rule(setting: StyleSetting) {
    const fields: Record<string, LuaValue> = {
        key: setting.key,
        type: setting.type,
        must: settingMustBe(setting),
    }
    if (setting.options) fields.options = setting.options.map((o) => o.value)
    if (setting.default !== undefined) fields.default = setting.default
    if (setting.units) fields.units = setting.units
    if (setting.min !== undefined) fields.min = setting.min
    if (setting.bareUnit) fields.bareUnit = setting.bareUnit
    return lua(fields)
}

/** The generated block, markers included, as it sits in two-weeks.lua. */
export function styleSettingsLua(settings: readonly StyleSetting[] = STYLE_SETTINGS): string {
    return [
        LUA_RULES_BEGIN,
        'local RULES = {',
        ...settings.map((s) => `  ${rule(s)},`),
        '}',
        LUA_RULES_END,
    ].join('\n')
}

/** `filter` with its generated block replaced by the current one. */
export function withStyleSettingsLua(filter: string): string {
    const start = filter.indexOf(LUA_RULES_BEGIN)
    const end = filter.indexOf(LUA_RULES_END)
    if (start < 0 || end < start) throw new Error('two-weeks.lua has no generated rules block')
    return filter.slice(0, start) + styleSettingsLua() + filter.slice(end + LUA_RULES_END.length)
}
