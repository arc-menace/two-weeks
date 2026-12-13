// What every profile source shares: readers for loosely typed JSON, host matching, and the
// wrapper that turns a source's result into an outcome. No node and no packages, since the
// site's lookup demo bundles the sources for a browser and they all import this.

// Its own copy rather than listing/normalize's, which would pull in node-html-parser.
export type Obj = Record<string, unknown>
export const isObj = (value: unknown): value is Obj =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

export const list = (value: unknown): unknown[] =>
    Array.isArray(value) ? value : value == null ? [] : [value]

export const str = (value: unknown): string | null =>
    typeof value === 'string' && value.trim() ? value.trim() : null

/** Counts names, most common first, ties alphabetical. */
export function tally(names: (string | null)[], limit = 8): { name: string; count: number }[] {
    const counts = new Map<string, number>()
    for (const name of names) {
        if (name && !/^(?:n\/?a|none|tbd|-)$/i.test(name))
            counts.set(name, (counts.get(name) ?? 0) + 1)
    }
    return [...counts]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
        .slice(0, limit)
}

/** "acme.com" from "https://www.acme.com/about". */
export const bareHost = (url: string | URL) =>
    (typeof url === 'string' ? new URL(url) : url).hostname.toLowerCase().replace(/^www\./, '')

/** Whether `url` is on `host` or one of its subdomains. */
export function onHost(url: string, host: string): boolean {
    try {
        const candidate = bareHost(url)
        return candidate === host || candidate.endsWith(`.${host}`)
    } catch {
        return false
    }
}

/** Runs one source, turning a thrown request into 'error' and an empty result into 'none'. */
export async function runSource<T>(
    read: () => Promise<T | null>,
): Promise<{ value: T | null; outcome: 'found' | 'none' | 'error' }> {
    try {
        const value = await read()
        return { value, outcome: value ? 'found' : 'none' }
    } catch (err) {
        console.warn('[profile]', err instanceof Error ? err.message : err)
        return { value: null, outcome: 'error' }
    }
}
