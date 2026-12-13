// Reads the site's switch for the public registries. Only a packaged app calls initSourceSwitch:
// dev, the tests and the CLI leave it unset, and every source is on with its defaults.
import { readFile } from 'node:fs/promises'
import {
    parseSourceSwitch,
    sourceAllowed,
    SOURCE_SWITCH_URL,
    type SourceRule,
    type SourceSwitch,
    type SwitchedSource,
} from '../../shared/sourceSwitch'
import { writeAtomic } from '../atomicWrite'
import { isObj } from '../listing/normalize'
import { getJson } from './request'

const HOUR_MS = 60 * 60 * 1000
// The site answers a complaint within this long, plus GitHub Pages' ten-minute cache.
const MAX_AGE_MS = 6 * HOUR_MS
const RETRY_MS = HOUR_MS

type Saved = { rules: SourceSwitch; fetchedAt: number }

let config: { cacheFile: string; version: string } | null = null
let loaded: { rules: Promise<SourceSwitch>; expires: number } | null = null

export function initSourceSwitch(cacheFile: string, version: string) {
    config = { cacheFile, version }
    loaded = null
}

async function readSaved(file: string): Promise<Saved | null> {
    try {
        const data: unknown = JSON.parse(await readFile(file, 'utf8'))
        if (!isObj(data) || typeof data.fetchedAt !== 'number') return null
        const rules = parseSourceSwitch({ sources: data.rules })
        return rules ? { rules, fetchedAt: data.fetchedAt } : null
    } catch {
        return null
    }
}

async function save(file: string, saved: Saved) {
    await writeAtomic(file, JSON.stringify(saved), { makeFolder: true })
}

/** The disk copy while fresh, else a fetch. A failed fetch or a file that doesn't parse keeps
 *  the older copy, and with none, every source is on. */
async function load(file: string): Promise<{ rules: SourceSwitch; expires: number }> {
    const saved = await readSaved(file)
    if (saved && Date.now() - saved.fetchedAt < MAX_AGE_MS)
        return { rules: saved.rules, expires: saved.fetchedAt + MAX_AGE_MS }
    try {
        const rules = parseSourceSwitch(await getJson(SOURCE_SWITCH_URL))
        if (!rules) throw new Error(`${SOURCE_SWITCH_URL}: unreadable`)
        const fresh = { rules, fetchedAt: Date.now() }
        await save(file, fresh).catch((err) =>
            console.warn('[sources] could not cache the switch:', err),
        )
        return { rules, expires: fresh.fetchedAt + MAX_AGE_MS }
    } catch (err) {
        console.warn('[sources]', err instanceof Error ? err.message : err)
        return { rules: saved?.rules ?? {}, expires: Date.now() + RETRY_MS }
    }
}

async function rules(): Promise<SourceSwitch> {
    if (!config) return {}
    if (!loaded || Date.now() >= loaded.expires) {
        const loading = load(config.cacheFile)
        const entry = { rules: loading.then((l) => l.rules), expires: Infinity }
        void loading.then((l) => (entry.expires = l.expires))
        loaded = entry
    }
    return loaded.rules
}

export async function sourceRule(name: SwitchedSource): Promise<SourceRule | undefined> {
    return (await rules())[name]
}

export async function sourceOn(name: SwitchedSource): Promise<boolean> {
    return sourceAllowed(await sourceRule(name), config?.version ?? '0')
}
