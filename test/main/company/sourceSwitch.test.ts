// The site's switch for the public registries: which are on, for which versions, how slowly SEC
// is asked, and what a missing, failed or malformed file leaves in place. The module keeps the
// rules in memory, so each test imports a fresh copy, as after a relaunch.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SOURCE_SWITCH_URL } from '../../../src/shared/sourceSwitch'
import { fakeWeb, fixture, type Reply } from './fakeWeb'
import { unspaceFreshSiteQueue } from '../helpers/siteQueue'

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn(() => Promise.resolve()) }))
const slept = vi.mocked(sleep)

let sourceSwitch: typeof import('../../../src/main/company/sourceSwitch')
let dir: string
let file: string

/** A fresh module pointed at the same cache file; `version` null leaves it unset, as in dev. */
async function launch(version: string | null = '1.2.0') {
    vi.resetModules()
    await unspaceFreshSiteQueue()
    sourceSwitch = await import('../../../src/main/company/sourceSwitch')
    if (version) sourceSwitch.initSourceSwitch(file, version)
}

const served = (sources: unknown): Reply => ({
    type: 'application/json',
    body: JSON.stringify({ sources }),
})
const switchFetches = (web: { requested: string[] }) =>
    web.requested.filter((url) => url === SOURCE_SWITCH_URL).length
const hours = (n: number) => vi.setSystemTime(Date.now() + n * 3_600_000)
const allOn = () =>
    Promise.all([
        sourceSwitch.sourceOn('sec'),
        sourceSwitch.sourceOn('gleif'),
        sourceSwitch.sourceOn('wikidata'),
    ])

beforeEach(async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 9, 1, 12))
    slept.mockClear()
    dir = await mkdtemp(path.join(tmpdir(), 'source-switch-'))
    file = path.join(dir, 'cache', 'sources.json')
})
afterEach(async () => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
})

describe('source switch', () => {
    it('leaves every source on and asks nothing when unset, as in dev', async () => {
        const web = fakeWeb({ [SOURCE_SWITCH_URL]: served({ sec: { enabled: false } }) })
        await launch(null)
        expect(await allOn()).toEqual([true, true, true])
        expect(web.requested).toEqual([])
    })

    it('turns off a source the file turns off and leaves the rest on', async () => {
        fakeWeb({ [SOURCE_SWITCH_URL]: served({ sec: { enabled: false } }) })
        await launch()
        expect(await allOn()).toEqual([false, true, true])
    })

    it.each([
        ['1.2.0', '1.3', false],
        ['1.3.0', '1.3', true],
        ['1.10.0', '1.9.0', true],
        ['1.3.0-beta.1', '1.3.0', false],
        ['1.3.0-beta.1', '1.2.9', true],
        ['1.0.0-beta.9', '1.0.0-beta.10', false],
        ['1.0.0-beta.10', '1.0.0-beta.10', true],
        ['1.0.0', '1.0.0-beta.10', true],
        ['0.9.9', '1.0.0', false],
    ])('version %s with disabledBelow %s is on: %s', async (version, below, on) => {
        fakeWeb({ [SOURCE_SWITCH_URL]: served({ sec: { enabled: true, disabledBelow: below } }) })
        await launch(version)
        expect(await sourceSwitch.sourceOn('sec')).toBe(on)
    })

    it('ignores a malformed entry and an unknown source, keeping their defaults', async () => {
        fakeWeb({
            [SOURCE_SWITCH_URL]: served({
                sec: { enabled: 'no' },
                wikidata: { enabled: false, disabledBelow: 'soon' },
                gleif: { enabled: false },
                linkedin: { enabled: false },
            }),
        })
        await launch()
        expect(await allOn()).toEqual([true, false, true])
    })

    it('leaves every source on when the first fetch fails or the file is not a switch', async () => {
        for (const reply of [{ status: 503, body: '' }, served(null), { body: '<html>' }]) {
            fakeWeb({ [SOURCE_SWITCH_URL]: reply })
            await launch()
            expect(await allOn()).toEqual([true, true, true])
        }
    })

    it('keeps the last good copy across a relaunch when a refetch fails or is unreadable', async () => {
        const web = fakeWeb({ [SOURCE_SWITCH_URL]: served({ gleif: { enabled: false } }) })
        await launch()
        expect(await sourceSwitch.sourceOn('gleif')).toBe(false)

        for (const reply of [{ status: 503, body: '' }, served('nope')]) {
            hours(7)
            web.routes[SOURCE_SWITCH_URL] = reply
            await launch()
            expect(await sourceSwitch.sourceOn('gleif')).toBe(false)
        }
        expect(switchFetches(web)).toBe(3)
    })

    it('reads from disk within 6 hours, then fetches again, in a session that stays open too', async () => {
        const web = fakeWeb({ [SOURCE_SWITCH_URL]: served({ sec: { enabled: false } }) })
        await launch()
        await allOn()
        hours(5)
        await launch()
        expect(await sourceSwitch.sourceOn('sec')).toBe(false)
        expect(switchFetches(web)).toBe(1)

        web.routes[SOURCE_SWITCH_URL] = served({ sec: { enabled: true } })
        hours(1)
        expect(await sourceSwitch.sourceOn('sec')).toBe(true)
        expect(switchFetches(web)).toBe(2)
    })

    it('tries again an hour after a failed fetch', async () => {
        const web = fakeWeb({ [SOURCE_SWITCH_URL]: { status: 503, body: '' } })
        await launch()
        await allOn()
        await sourceSwitch.sourceOn('sec')
        expect(switchFetches(web)).toBe(1)

        web.routes[SOURCE_SWITCH_URL] = served({ sec: { enabled: false } })
        hours(1)
        expect(await sourceSwitch.sourceOn('sec')).toBe(false)
        expect(switchFetches(web)).toBe(2)
    })
})

describe('SEC spacing from the switch', () => {
    const TICKERS = 'https://www.sec.gov/files/company_tickers.json'
    const APPLE = 'https://data.sec.gov/submissions/CIK0000320193.json'

    /** The gap waited before the second sec.gov request, given the switch's minGapMs. */
    async function gapFor(minGapMs: number) {
        slept.mockClear()
        fakeWeb({
            [SOURCE_SWITCH_URL]: served({ sec: { enabled: true, minGapMs } }),
            [TICKERS]: fixture('sec-tickers.json'),
            [APPLE]: fixture('sec-submissions.json'),
        })
        await launch()
        const registries = await import('../../../src/main/company/registries')
        await registries.readSec('apple.com', ['Nasdaq:AAPL'], [])
        return slept.mock.calls[0]![0] as number
    }

    it('waits the longer gap the switch asks for', async () => {
        expect(await gapFor(5000)).toBeGreaterThan(4900)
    })

    it('never goes under a second or over a minute', async () => {
        expect(await gapFor(0)).toBeGreaterThan(900)
        expect(await gapFor(0)).toBeLessThanOrEqual(1000)
        expect(await gapFor(10 * 60_000)).toBeLessThanOrEqual(60_000)
    })
})
