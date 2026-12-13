// The one source of every stamp the app writes (sc-329): a hybrid logical clock, docs/data.md has why.
// Pure on purpose: no db or node imports, so the property tests drive it with a fake wall.

/** A clock reading: wall milliseconds, a counter for readings within one, and the device that took it. */
export type Hlc = { wall: number; counter: number; device: string }

export type ClockOptions = {
    deviceId: string
    /** Physical time in ms; tests pass their own. */
    wall?: () => number
    /** The newest stamp this install ever wrote, so a restart can't hand out an older one. */
    last?: Hlc | null
}

export interface Clock {
    /** A new stamp for `version`: sorts as a plain string after every stamp this clock gave or saw. */
    now(): string
    /** The clock's wall as ISO text, for the columns that stay ISO (`objectUpdated`, `objectDeleted`, ...). Never goes back. */
    nowIso(): string
    /** The same as a `Date`, for code that works out days and months from now. */
    nowDate(): Date
    /** An ISO reading later than every one this clock gave before, for a cascade's delete stamp. */
    nowIsoUnique(): string
    /** Takes in another device's stamp so the next local one sorts after it. */
    receive(stamp: string): string
}

/** Fixed width so the counter sorts as text; past it the next reading moves the wall on instead. */
export const MAX_COUNTER = 0xffff

/** A remote stamp further ahead than this is refused, so one bad clock can't drag every stamp after it. */
export const MAX_DRIFT_MS = 60 * 60 * 1000

const ISO = String.raw`\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z`
const DEVICE = /^[0-9a-z-]+$/
const STAMP = new RegExp(String.raw`^(${ISO})-([0-9a-f]{4})-([0-9a-z-]+)$`)

export class ClockDriftError extends Error {
    constructor(stamp: string, aheadMs: number) {
        super(`stamp ${stamp} is ${Math.round(aheadMs / 1000)}s ahead of this device's clock`)
        this.name = 'ClockDriftError'
    }
}

export function formatHlc({ wall, counter, device }: Hlc): string {
    return `${new Date(wall).toISOString()}-${counter.toString(16).padStart(4, '0')}-${device}`
}

/** Null for anything not a stamp, such as the `''` a row written outside the app reads. */
export function parseHlc(stamp: string): Hlc | null {
    const match = STAMP.exec(stamp)
    if (!match) return null
    const wall = Date.parse(match[1]!)
    if (Number.isNaN(wall)) return null
    return { wall, counter: parseInt(match[2]!, 16), device: match[3]! }
}

export function createClock({ deviceId, wall = Date.now, last = null }: ClockOptions): Clock {
    const device = deviceId.toLowerCase()
    // A device id the parser can't read back would make every stamp unreadable to sync.
    if (!DEVICE.test(device)) throw new Error(`not a device id: ${JSON.stringify(deviceId)}`)
    let state = { wall: last?.wall ?? 0, counter: last?.counter ?? 0 }

    // Overflowing the counter borrows the next millisecond, so readings never repeat or reorder.
    function settle(nextWall: number, nextCounter: number) {
        state =
            nextCounter > MAX_COUNTER
                ? { wall: nextWall + 1, counter: 0 }
                : { wall: nextWall, counter: nextCounter }
        return { ...state, device }
    }

    function tick(): Hlc {
        const physical = wall()
        if (physical > state.wall) return settle(physical, 0)
        return settle(state.wall, state.counter + 1)
    }

    // Spends no counter (-1 leaves 0 for the next stamp), so objectCreated doesn't move version's.
    function read(): number {
        const physical = wall()
        if (physical > state.wall) state = { wall: physical, counter: -1 }
        return state.wall
    }

    // Strictly past state.wall, the newest reading given, so restore can't mistake an earlier delete for the cascade.
    function readUnique(): number {
        state = { wall: Math.max(wall(), state.wall + 1), counter: -1 }
        return state.wall
    }

    return {
        now: () => formatHlc(tick()),
        nowIso: () => new Date(read()).toISOString(),
        nowDate: () => new Date(read()),
        nowIsoUnique: () => new Date(readUnique()).toISOString(),
        receive(stamp) {
            const remote = parseHlc(stamp)
            if (!remote) throw new Error(`not a clock stamp: ${JSON.stringify(stamp)}`)
            const physical = wall()
            if (remote.wall - physical > MAX_DRIFT_MS) {
                throw new ClockDriftError(stamp, remote.wall - physical)
            }
            const nextWall = Math.max(state.wall, remote.wall, physical)
            const counter =
                nextWall === state.wall && nextWall === remote.wall
                    ? Math.max(state.counter, remote.counter) + 1
                    : nextWall === state.wall
                      ? state.counter + 1
                      : nextWall === remote.wall
                        ? remote.counter + 1
                        : 0
            return formatHlc(settle(nextWall, counter))
        },
    }
}

let installed: Clock | null = null

/** Main starts it from the database once migrations ran (`startClock`); tests install their own. */
export function installClock(clock: Clock) {
    installed = clock
}

function clock(): Clock {
    if (!installed)
        throw new Error('clock not started — call startClock(deviceId) after the migrations')
    return installed
}

export const now = () => clock().now()
export const nowIso = () => clock().nowIso()
export const nowDate = () => clock().nowDate()
export const nowIsoUnique = () => clock().nowIsoUnique()
export const receive = (stamp: string) => clock().receive(stamp)
