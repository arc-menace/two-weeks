// The remote switch for the public registries the company profile asks, served by the site at
// SOURCE_SWITCH_URL. Every install sends the project's contact, so this is how the project answers
// a complaint without an update. Shared with the site's tests, which check the published file.

export const SOURCE_SWITCH_URL = 'https://two-weeks.net/config/v1/sources.json'

export const SWITCHED_SOURCES = ['sec', 'gleif', 'wikidata'] as const
export type SwitchedSource = (typeof SWITCHED_SOURCES)[number]

export type SourceRule = {
    enabled: boolean
    /** Off for app versions below this one ("1.2.0" or "1.2.0-beta.3"). */
    disabledBelow?: string
    /** At least this long between requests, where the source spaces them (SEC). */
    minGapMs?: number
}

export type SourceSwitch = Partial<Record<SwitchedSource, SourceRule>>

const isObj = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

const VERSION = /^\d+(?:\.\d+){0,2}(?:-[0-9a-z-]+(?:\.[0-9a-z-]+)*)?$/i

function parseRule(value: unknown): SourceRule | null {
    if (!isObj(value) || typeof value.enabled !== 'boolean') return null
    const rule: SourceRule = { enabled: value.enabled }
    if (value.disabledBelow !== undefined) {
        if (typeof value.disabledBelow !== 'string' || !VERSION.test(value.disabledBelow))
            return null
        rule.disabledBelow = value.disabledBelow
    }
    if (value.minGapMs !== undefined) {
        if (typeof value.minGapMs !== 'number' || !(value.minGapMs >= 0)) return null
        rule.minGapMs = value.minGapMs
    }
    return rule
}

/** The file's rules, or null when it isn't one. A malformed entry or an unknown source is left
 *  out, so that source keeps its default. */
export function parseSourceSwitch(data: unknown): SourceSwitch | null {
    if (!isObj(data) || !isObj(data.sources)) return null
    const result: SourceSwitch = {}
    for (const name of SWITCHED_SOURCES) {
        const rule = parseRule(data.sources[name])
        if (rule) result[name] = rule
    }
    return result
}

/** Two dotted parts of a prerelease: numbers by size, and below words. */
function comparePart(a: string, b: string): number {
    const [x, y] = [/^\d+$/.test(a), /^\d+$/.test(b)]
    if (x && y) return Math.sign(Number(a) - Number(b))
    if (x !== y) return x ? -1 : 1
    return a === b ? 0 : a < b ? -1 : 1
}

/** -1, 0 or 1, ordered as semver does: a prerelease comes before its release, and beta.9 before
 *  beta.10. Missing parts are 0, and build metadata ("+5") is ignored. */
export function compareVersions(a: string, b: string): number {
    const parse = (version: string) => {
        const [, core, prerelease] = version.match(/^([^-+]*)(?:-([^+]*))?/)!
        return { core: core!.split('.').map((p) => Number(p) || 0), pre: prerelease?.split('.') }
    }
    const [x, y] = [parse(a), parse(b)]
    for (let i = 0; i < Math.max(x.core.length, y.core.length); i++) {
        const d = (x.core[i] ?? 0) - (y.core[i] ?? 0)
        if (d) return Math.sign(d)
    }
    if (!x.pre || !y.pre) return x.pre ? -1 : y.pre ? 1 : 0
    for (let i = 0; i < Math.min(x.pre.length, y.pre.length); i++) {
        const d = comparePart(x.pre[i]!, y.pre[i]!)
        if (d) return d
    }
    return Math.sign(x.pre.length - y.pre.length)
}

export function sourceAllowed(rule: SourceRule | undefined, appVersion: string): boolean {
    if (!rule) return true
    if (!rule.enabled) return false
    return !rule.disabledBelow || compareVersions(appVersion, rule.disabledBelow) >= 0
}
