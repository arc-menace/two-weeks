import { describe, expect, it } from 'vitest'
import {
    ClockDriftError,
    createClock,
    formatHlc,
    MAX_COUNTER,
    MAX_DRIFT_MS,
    parseHlc,
    type Clock,
} from '../../../src/db/clock'

const A = 'aaaaaaaa-0000-4000-8000-000000000001'
const B = 'bbbbbbbb-0000-4000-8000-000000000002'
const T0 = Date.UTC(2030, 0, 1)

/** A clock on a wall the test moves. */
function onWall(deviceId: string, at = T0, last?: Parameters<typeof createClock>[0]['last']) {
    const wall = { ms: at }
    const clock = createClock({ deviceId, wall: () => wall.ms, last })
    return { clock, wall }
}

/** Stamps sort as plain strings, never `localeCompare`, the same way sync will compare them. */
function expectAscending(stamps: string[]) {
    for (let i = 1; i < stamps.length; i++) {
        if (!(stamps[i]! > stamps[i - 1]!)) {
            throw new Error(`stamp ${i} (${stamps[i]}) does not sort after ${stamps[i - 1]}`)
        }
    }
}

/** Seeded so a failing run reproduces; mulberry32. */
function rng(seed: number) {
    let s = seed >>> 0
    return () => {
        s = (s + 0x6d2b79f5) >>> 0
        let t = s
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}
const SEEDS = Array.from({ length: 25 }, (_, i) => i + 1)

/** A wall step that mostly moves on, sometimes stalls, and sometimes jumps back by up to a day. */
function wallStep(random: () => number) {
    const r = random()
    if (r < 0.3) return 0
    if (r < 0.8) return Math.floor(random() * 50)
    return -Math.floor(random() * 86_400_000)
}

describe('stamps', () => {
    it('reads as the ISO wall, a 4-hex counter and the device id', () => {
        const { clock } = onWall(A)
        expect(clock.now()).toBe(`2030-01-01T00:00:00.000Z-0000-${A}`)
        expect(clock.now()).toBe(`2030-01-01T00:00:00.000Z-0001-${A}`)
    })

    it('parses back to what it formats', () => {
        const hlc = { wall: T0 + 1234, counter: 0xbeef, device: B }
        expect(parseHlc(formatHlc(hlc))).toEqual(hlc)
    })

    it('refuses a device id it could not read back', () => {
        expect(() => createClock({ deviceId: 'laptop one' })).toThrow('not a device id')
    })

    it.each([
        '',
        'zzzz',
        '2030-01-01T00:00:00.000Z',
        '2030-01-01T00:00:00.000Z-0002',
        '2030-01-01T00:00:00.000Z-xyz1-a',
    ])('reads %j as no stamp', (stamp) => {
        expect(parseHlc(stamp)).toBeNull()
    })

    it('sorts by wall, then counter, then device', () => {
        const stamps = [
            { wall: T0, counter: 0, device: A },
            { wall: T0, counter: 0, device: B },
            { wall: T0, counter: 1, device: A },
            { wall: T0 + 1, counter: 0, device: A },
        ].map(formatHlc)
        expectAscending(stamps)
    })

    it('lowercases the device id, so one device sorts as one', () => {
        const { clock } = onWall(A.toUpperCase())
        expect(clock.now().endsWith(A)).toBe(true)
    })

    it('sorts after the blank version a row written outside the app reads', () => {
        expect(onWall(A).clock.now() > '').toBe(true)
    })
})

describe('monotonicity', () => {
    it.each(SEEDS)('every stamp sorts after the last, whatever the wall does (seed %i)', (seed) => {
        const random = rng(seed)
        const { clock, wall } = onWall(A)
        const stamps: string[] = []
        const isos: string[] = []
        for (let i = 0; i < 500; i++) {
            wall.ms += wallStep(random)
            const op = random()
            if (op < 0.5) stamps.push(clock.now())
            else if (op < 0.7) isos.push(clock.nowIso())
            else if (op < 0.75) isos.push(clock.nowDate().toISOString())
            else isos.push(clock.nowIsoUnique())
        }
        expectAscending(stamps)
        // ISO text has no counter, so readings in one millisecond repeat; it still never goes back.
        for (let i = 1; i < isos.length; i++) expect(isos[i]! >= isos[i - 1]!).toBe(true)
    })

    it('keeps sorting past ffff stamps in one millisecond', () => {
        const { clock } = onWall(A)
        const stamps = Array.from({ length: MAX_COUNTER + 3 }, () => clock.now())
        expectAscending(stamps)
        expect(stamps.at(-1)).toBe(`2030-01-01T00:00:00.001Z-0001-${A}`)
    })

    it('goes back to the wall once the wall passes the counter overflow', () => {
        const { clock, wall } = onWall(A)
        for (let i = 0; i <= MAX_COUNTER + 1; i++) clock.now()
        wall.ms += 5
        expect(clock.now()).toBe(`2030-01-01T00:00:00.005Z-0000-${A}`)
    })

    it('hands out a unique reading after every earlier one in the same millisecond (sc-554)', () => {
        const { clock } = onWall(A)
        const earlier = clock.nowIso()
        const first = clock.nowIsoUnique()
        const second = clock.nowIsoUnique()
        expect([earlier, first, second]).toEqual([
            '2030-01-01T00:00:00.000Z',
            '2030-01-01T00:00:00.001Z',
            '2030-01-01T00:00:00.002Z',
        ])
        expect(clock.nowIso()).toBe(second)
        expect(clock.now()).toBe(`${second}-0000-${A}`)
    })

    it('starts a unique reading after the last stamp it resumes from (sc-554)', () => {
        const { clock } = onWall(A, T0, { wall: T0, counter: 3, device: A })
        expect(clock.nowIsoUnique()).toBe('2030-01-01T00:00:00.001Z')
    })

    it('spends no counter on an ISO reading', () => {
        const { clock } = onWall(A)
        clock.nowIso()
        clock.nowDate()
        expect(clock.now()).toBe(`2030-01-01T00:00:00.000Z-0000-${A}`)
    })

    it('stamps after the last reading it was started from, with the wall set back', () => {
        const last = { wall: T0 + 60_000, counter: 7, device: A }
        const { clock } = onWall(A, T0, last)
        expect(clock.now()).toBe(formatHlc({ ...last, counter: 8 }))
    })

    it('follows the wall again once it passes that reading', () => {
        const { clock, wall } = onWall(A, T0, { wall: T0 + 10, counter: 3, device: A })
        wall.ms = T0 + 20
        expect(clock.now()).toBe(`2030-01-01T00:00:00.020Z-0000-${A}`)
    })
})

describe('clock skew', () => {
    /** Two laptops whose walls disagree by up to `skew`, trading stamps at random. */
    function laptops(random: () => number, skew: number) {
        const offset = Math.floor((random() * 2 - 1) * skew)
        const a = onWall(A, T0)
        const b = onWall(B, T0 + offset)
        return { a, b, tick: (ms: number) => ((a.wall.ms += ms), (b.wall.ms += ms)) }
    }

    it.each(SEEDS)('a stamp sorts after every stamp its device has seen (seed %i)', (seed) => {
        const random = rng(seed)
        const { a, b, tick } = laptops(random, 10 * 60_000)
        // The newest stamp each laptop has written or received.
        const seen = new Map<Clock, string>([
            [a.clock, ''],
            [b.clock, ''],
        ])
        for (let i = 0; i < 400; i++) {
            tick(Math.floor(random() * 20))
            const [from, to] = random() < 0.5 ? [a.clock, b.clock] : [b.clock, a.clock]
            const stamp = from.now()
            expect(stamp > seen.get(from)!).toBe(true)
            seen.set(from, stamp)
            if (random() < 0.4) {
                const merged = to.receive(stamp)
                expect(merged > stamp).toBe(true)
                expect(merged > seen.get(to)!).toBe(true)
                seen.set(to, merged)
            }
        }
    })

    it('lets an edit made after reading a faster laptop win, though its wall is behind', () => {
        const fast = onWall(A, T0 + 5 * 60_000)
        const slow = onWall(B, T0)
        const theirs = fast.clock.now()
        slow.clock.receive(theirs)
        slow.wall.ms += 1
        expect(slow.clock.now() > theirs).toBe(true)
    })

    it('breaks a tie between two laptops on the same millisecond by device id', () => {
        const a = onWall(A).clock.now()
        const b = onWall(B).clock.now()
        expect(a).not.toBe(b)
        expect(a < b).toBe(true)
    })
})

describe('receive', () => {
    it.each(SEEDS)('merges to after both sides and keeps its own device (seed %i)', (seed) => {
        const random = rng(seed)
        const { clock, wall } = onWall(A)
        let local = clock.now()
        for (let i = 0; i < 300; i++) {
            wall.ms += wallStep(random)
            const remote = formatHlc({
                wall: wall.ms + Math.floor((random() * 2 - 1) * MAX_DRIFT_MS),
                // Now and then a full counter, so the merge has to borrow the next millisecond.
                counter: random() < 0.05 ? MAX_COUNTER : Math.floor(random() * 4),
                device: B,
            })
            const merged = clock.receive(remote)
            expect(merged > remote).toBe(true)
            expect(merged > local).toBe(true)
            expect(parseHlc(merged)!.device).toBe(A)
            local = clock.now()
            expect(local > merged).toBe(true)
        }
    })

    it('takes the larger counter plus one when both sides share a millisecond', () => {
        const { clock } = onWall(A)
        clock.now()
        expect(clock.receive(formatHlc({ wall: T0, counter: 9, device: B }))).toBe(
            formatHlc({ wall: T0, counter: 10, device: A }),
        )
    })

    it('starts the counter over when the wall is ahead of both', () => {
        const { clock, wall } = onWall(A)
        clock.now()
        wall.ms += 100
        expect(clock.receive(formatHlc({ wall: T0 + 50, counter: 9, device: B }))).toBe(
            formatHlc({ wall: T0 + 100, counter: 0, device: A }),
        )
    })

    it('carries a stamp up to the drift limit ahead', () => {
        const { clock } = onWall(A)
        const ahead = formatHlc({ wall: T0 + MAX_DRIFT_MS, counter: 0, device: B })
        expect(clock.receive(ahead)).toBe(
            formatHlc({ wall: T0 + MAX_DRIFT_MS, counter: 1, device: A }),
        )
    })

    it('refuses a stamp past the drift limit and stays where it was', () => {
        const { clock } = onWall(A)
        const before = clock.now()
        const ahead = formatHlc({ wall: T0 + MAX_DRIFT_MS + 1, counter: 0, device: B })
        expect(() => clock.receive(ahead)).toThrow(ClockDriftError)
        expect(clock.now()).toBe(formatHlc({ ...parseHlc(before)!, counter: 1 }))
    })

    it('refuses something that is not a stamp', () => {
        expect(() => onWall(A).clock.receive('')).toThrow('not a clock stamp')
    })
})
