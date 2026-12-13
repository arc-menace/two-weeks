// The published switch for the app's registries. A typo here would only be ignored by the app,
// so this catches it before it ships.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseSourceSwitch, SWITCHED_SOURCES } from '../../src/shared/sourceSwitch'

const published: unknown = JSON.parse(
    readFileSync(new URL('../public/config/v1/sources.json', import.meta.url), 'utf8'),
)

describe('config/v1/sources.json', () => {
    it("parses with the app's parser and has an entry for every source", () => {
        const rules = parseSourceSwitch(published)
        expect(rules).not.toBeNull()
        expect(Object.keys(rules!).sort()).toEqual([...SWITCHED_SOURCES].sort())
    })

    it('names no source the app does not know', () => {
        const sources = (published as { sources: Record<string, unknown> }).sources
        expect(
            Object.keys(sources).filter((name) => !SWITCHED_SOURCES.includes(name as never)),
        ).toEqual([])
    })
})
