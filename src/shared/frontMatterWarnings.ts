// Front matter style settings (sc-416): keys that do nothing (one no style reads,
// or a setting left empty, as an unquoted `#1f4e79` is a YAML comment), and taking
// the settings out so a style renders as designed. Warnings, never errors: users
// and other tools may add keys of their own.
import { t } from '../i18n'
import { frontMatterKeyOf, parseFrontMatter, withFrontMatterEntries } from './documents'
import { APP_KEYS } from './frontMatterKeys'
import { MAX_PAGES_KEY } from './resumeValidation'
import { STYLE_SETTINGS, type StyleSchema, type StyleSetting } from './styleSettings'

export type FrontMatterWarning = { key: string; line: number; message: string }

/** The settings a render reads under `schema`; built-in keys always count. */
function settingsOf(schema: StyleSchema | null): readonly StyleSetting[] {
    if (schema?.kind !== 'declared') return STYLE_SETTINGS
    const declared = new Set(schema.settings.map((s) => s.key))
    return [...schema.settings, ...STYLE_SETTINGS.filter((s) => !declared.has(s.key))]
}

/**
 * The warnings for `content`'s front matter, by its 1-based line. Unknown keys
 * only once the saved style's schema is known (`fixed` or `declared`), since a
 * schema that didn't load would call every declared key unknown.
 */
export function frontMatterWarnings(
    content: string,
    schema: StyleSchema | null,
): FrontMatterWarning[] {
    const front = parseFrontMatter(content)
    if (front.error || !front.data) return []
    const data = front.data
    const byKey = new Map(settingsOf(schema).map((s) => [s.key, s]))
    const knowsKeys = schema?.kind === 'fixed' || schema?.kind === 'declared'

    const lines = content.split(/\r?\n/)
    const lineOf = new Map<string, number>()
    // The block runs from line 2 to the closing `---`.
    for (let i = 1; i < lines.length && !/^---[ \t]*$/.test(lines[i]!); i++) {
        const key = frontMatterKeyOf(lines[i]!)?.key
        if (key && !lineOf.has(key)) lineOf.set(key, i + 1)
    }

    const warnings: FrontMatterWarning[] = []
    for (const key of Object.keys(data)) {
        const line = lineOf.get(key) ?? 1
        const setting = byKey.get(key)
        if (setting || key === MAX_PAGES_KEY) {
            const value = data[key]
            if (value === null || (typeof value === 'string' && !value.trim()))
                warnings.push({
                    key,
                    line,
                    message: t(
                        setting?.type === 'color'
                            ? 'shared.frontMatterWarnings.emptyColor'
                            : 'shared.frontMatterWarnings.empty',
                        { key },
                    ),
                })
        } else if (knowsKeys && !APP_KEYS.has(key)) {
            warnings.push({ key, line, message: t('shared.frontMatterWarnings.unknown', { key }) })
        }
    }
    return warnings
}

/** The style's own setting keys as the Style form shows them, `max-pages` aside: it is the app's. */
export function styleSettingKeys(schema: StyleSchema | null): string[] {
    if (schema?.kind === 'error') return []
    const settings = schema?.kind === 'declared' ? schema.settings : STYLE_SETTINGS
    return settings.map((s) => s.key).filter((k) => k !== MAX_PAGES_KEY)
}

/**
 * `content` without the front matter entries for `keys`, every other line kept;
 * unchanged when none is set, null when the block doesn't parse.
 */
export function withoutSettings(content: string, keys: Iterable<string>): string | null {
    const front = parseFrontMatter(content)
    if (front.error) return null
    const data = front.data
    if (!data) return front.present ? null : content
    const set = [...new Set(keys)].filter((k) => k in data)
    if (!set.length) return content
    return withFrontMatterEntries(
        content,
        set.map((k) => [k, []]),
    )
}
