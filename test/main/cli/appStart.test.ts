// Starting the app from the CLI, with the process, files and clock faked: the lock race
// with an app that is just quitting, the retry, and the marker that makes a second CLI
// wait on a start instead of racing it. No app is ever spawned here.
import { EventEmitter } from 'node:events'
import type net from 'node:net'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
    CliError,
    DEV_LOG,
    LOCK_LOST_GRACE_MS,
    POLL_MS,
    START_TIMEOUT_MS,
    pollSocket,
    spawnDevApp,
    startApp,
    type StartDeps,
} from '../../../src/cli/connection'
import { startingFile } from '../../../src/rpc/paths'

const USER_DATA = path.join('fake', 'userData')
const MARKER = startingFile(USER_DATA)
const TARGET = 'fake-socket'
const SOCKET = { fake: 'socket' } as unknown as net.Socket

class FakeChild extends EventEmitter {
    unref = vi.fn()
    constructor(readonly pid: number | undefined) {
        super()
    }
}

type Fake = StartDeps & {
    files: Map<string, string>
    clock: { now: number }
    children: FakeChild[]
    /** Pids `kill(pid, 0)` finds; others throw ESRCH. */
    alive: Set<number>
}

/** Sleeping moves the clock; `answers` says when the socket answers. */
function fakeDeps(answers: (now: number, tries: number) => boolean = () => false): Fake {
    const files = new Map<string, string>()
    const clock = { now: 1_000_000 }
    const children: FakeChild[] = []
    const alive = new Set<number>()
    let tries = 0
    return {
        files,
        clock,
        children,
        alive,
        spawn: vi.fn(() => {
            const child = new FakeChild(100 + children.length)
            children.push(child)
            return child
        }),
        fs: {
            readText: vi.fn((file: string) => {
                const text = files.get(file)
                if (text === undefined) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
                return text
            }),
            writeText: vi.fn((file: string, text: string) => void files.set(file, text)),
            remove: vi.fn((file: string) => void files.delete(file)),
            mkdir: vi.fn(),
            openLog: vi.fn(() => 7),
        },
        now: () => clock.now,
        sleep: vi.fn((ms: number) => {
            clock.now += ms
            return Promise.resolve()
        }),
        kill: vi.fn((pid: number) => {
            if (alive.has(pid)) return
            throw Object.assign(new Error('ESRCH'), { code: 'ESRCH' })
        }),
        tryConnect: vi.fn(() => Promise.resolve(answers(clock.now, ++tries) ? SOCKET : null)),
    }
}

async function failure(run: () => Promise<unknown>): Promise<CliError> {
    try {
        await run()
    } catch (err) {
        if (err instanceof CliError) return err
        throw err
    }
    throw new Error('expected a CliError')
}

describe('pollSocket', () => {
    it('tries every POLL_MS until the socket answers', async () => {
        const deps = fakeDeps((_now, tries) => tries === 3)
        const start = deps.clock.now
        expect(await pollSocket(TARGET, start + 10_000, () => false, deps)).toBe(SOCKET)
        expect(deps.tryConnect).toHaveBeenCalledTimes(3)
        expect(deps.tryConnect).toHaveBeenCalledWith(TARGET)
        expect(deps.sleep).toHaveBeenCalledTimes(2)
        expect(deps.sleep).toHaveBeenCalledWith(POLL_MS)
        expect(deps.clock.now).toBe(start + 2 * POLL_MS)
    })

    it('gives up at the deadline without a last try past it', async () => {
        const deps = fakeDeps()
        const start = deps.clock.now
        expect(await pollSocket(TARGET, start + 3 * POLL_MS, () => false, deps)).toBeNull()
        expect(deps.tryConnect).toHaveBeenCalledTimes(3)
    })

    it('tries nothing once the deadline has passed', async () => {
        const deps = fakeDeps(() => true)
        expect(await pollSocket(TARGET, deps.clock.now, () => false, deps)).toBeNull()
        expect(deps.tryConnect).not.toHaveBeenCalled()
    })

    it('stops when giveUp says so, after the try that asked', async () => {
        const deps = fakeDeps()
        let calls = 0
        const result = await pollSocket(TARGET, deps.clock.now + 60_000, () => ++calls === 2, deps)
        expect(result).toBeNull()
        expect(deps.tryConnect).toHaveBeenCalledTimes(2)
        expect(deps.sleep).toHaveBeenCalledTimes(1)
    })
})

describe('spawnDevApp', () => {
    it('starts forge headless, detached, logging to DEV_LOG, and lets it outlive the CLI', () => {
        const deps = fakeDeps()
        const child = spawnDevApp(deps) as unknown as FakeChild
        expect(deps.fs.mkdir).toHaveBeenCalledWith(path.dirname(DEV_LOG))
        expect(deps.fs.openLog).toHaveBeenCalledWith(DEV_LOG)
        expect(deps.spawn).toHaveBeenCalledExactlyOnceWith(
            process.execPath,
            [expect.stringMatching(/electron-forge-start\.js$/), '--', '--headless'],
            expect.objectContaining({
                detached: true,
                stdio: ['ignore', 7, 7],
                windowsHide: true,
                cwd: expect.any(String) as string,
            }),
        )
        expect(child.unref).toHaveBeenCalledOnce()
    })
})

describe('startApp', () => {
    it('spawns the app, marks the start while it runs and clears the mark once it answers', async () => {
        const deps = fakeDeps((_now, tries) => tries === 2)
        let markedWhilePolling: string | undefined
        vi.mocked(deps.tryConnect).mockImplementation(() => {
            markedWhilePolling ??= deps.files.get(MARKER)
            return Promise.resolve(
                vi.mocked(deps.tryConnect).mock.calls.length === 2 ? SOCKET : null,
            )
        })
        const at = deps.clock.now

        expect(await startApp(TARGET, USER_DATA, deps)).toBe(SOCKET)

        expect(deps.spawn).toHaveBeenCalledOnce()
        expect(deps.fs.mkdir).toHaveBeenCalledWith(USER_DATA)
        expect(JSON.parse(markedWhilePolling!)).toEqual({ pid: 100, at })
        expect(deps.files.has(MARKER)).toBe(false)
    })

    it('marks a start with no pid as pid 0', async () => {
        const deps = fakeDeps((_now, tries) => tries === 1)
        vi.mocked(deps.spawn).mockImplementation(() => new FakeChild(undefined))
        await startApp(TARGET, USER_DATA, deps)
        expect(JSON.parse(vi.mocked(deps.fs.writeText).mock.calls[0]![1])).toMatchObject({ pid: 0 })
    })

    it('still starts when the marker cannot be written', async () => {
        const deps = fakeDeps((_now, tries) => tries === 1)
        vi.mocked(deps.fs.writeText).mockImplementation(() => {
            throw new Error('EACCES')
        })
        expect(await startApp(TARGET, USER_DATA, deps)).toBe(SOCKET)
    })

    it("leaves another CLI's marker in place", async () => {
        const deps = fakeDeps((_now, tries) => tries === 1)
        const theirs = JSON.stringify({ pid: 999, at: deps.clock.now })
        vi.mocked(deps.fs.writeText).mockImplementation(() => void deps.files.set(MARKER, theirs))
        await startApp(TARGET, USER_DATA, deps)
        expect(deps.files.get(MARKER)).toBe(theirs)
        expect(deps.fs.remove).not.toHaveBeenCalled()
    })

    it('waits on a start another CLI made instead of spawning a second app', async () => {
        const deps = fakeDeps((_now, tries) => tries === 4)
        deps.alive.add(555)
        deps.files.set(MARKER, JSON.stringify({ pid: 555, at: deps.clock.now - 1_000 }))

        expect(await startApp(TARGET, USER_DATA, deps)).toBe(SOCKET)

        expect(deps.spawn).not.toHaveBeenCalled()
        expect(deps.kill).toHaveBeenCalledWith(555, 0)
        // Theirs to clear, not this CLI's.
        expect(deps.files.has(MARKER)).toBe(true)
    })

    it("counts a start whose process this user can't signal as alive", async () => {
        const deps = fakeDeps((_now, tries) => tries === 1)
        vi.mocked(deps.kill).mockImplementation(() => {
            throw Object.assign(new Error('EPERM'), { code: 'EPERM' })
        })
        deps.files.set(MARKER, JSON.stringify({ pid: 555, at: deps.clock.now }))
        await startApp(TARGET, USER_DATA, deps)
        expect(deps.spawn).not.toHaveBeenCalled()
    })

    it('spawns its own once the other start dies without serving', async () => {
        const deps = fakeDeps((_now, tries) => tries === 4)
        deps.alive.add(555)
        deps.files.set(MARKER, JSON.stringify({ pid: 555, at: deps.clock.now }))
        vi.mocked(deps.sleep).mockImplementation((ms: number) => {
            deps.clock.now += ms
            deps.alive.delete(555)
            return Promise.resolve()
        })

        expect(await startApp(TARGET, USER_DATA, deps)).toBe(SOCKET)
        expect(deps.spawn).toHaveBeenCalledOnce()
    })

    it("ignores another CLI's start older than the start timeout, or whose process is gone", async () => {
        for (const record of [
            { pid: 555, at: 1_000_000 - START_TIMEOUT_MS },
            { pid: 556, at: 1_000_000 },
        ]) {
            const deps = fakeDeps((_now, tries) => tries === 1)
            deps.alive.add(555)
            deps.files.set(MARKER, JSON.stringify(record))
            await startApp(TARGET, USER_DATA, deps)
            expect(deps.spawn).toHaveBeenCalledOnce()
        }
    })

    it('ignores a marker that is not JSON', async () => {
        const deps = fakeDeps((_now, tries) => tries === 1)
        deps.files.set(MARKER, '{broken')
        await startApp(TARGET, USER_DATA, deps)
        expect(deps.spawn).toHaveBeenCalledOnce()
    })

    it('keeps polling for the grace period after the app exits, then tries again', async () => {
        const deps = fakeDeps()
        let exitedAt = 0
        vi.mocked(deps.tryConnect).mockImplementation(() => {
            // The first app loses the lock and exits on the first poll; the second serves.
            if (deps.children.length === 1 && !exitedAt) {
                exitedAt = deps.clock.now
                deps.children[0]!.emit('exit', 0)
            }
            return Promise.resolve(deps.children.length === 2 ? SOCKET : null)
        })

        expect(await startApp(TARGET, USER_DATA, deps)).toBe(SOCKET)

        expect(deps.spawn).toHaveBeenCalledTimes(2)
        const second = JSON.parse(vi.mocked(deps.fs.writeText).mock.calls[1]![1]) as { at: number }
        const secondAt = second.at
        expect(secondAt - exitedAt).toBeGreaterThan(LOCK_LOST_GRACE_MS)
        expect(secondAt - exitedAt).toBeLessThanOrEqual(LOCK_LOST_GRACE_MS + 2 * POLL_MS)
        expect(deps.files.has(MARKER)).toBe(false)
    })

    it('answers within the grace period after an exit without trying again', async () => {
        const deps = fakeDeps()
        vi.mocked(deps.tryConnect).mockImplementation(() => {
            const tries = vi.mocked(deps.tryConnect).mock.calls.length
            if (tries === 1) deps.children[0]!.emit('exit', 0)
            return Promise.resolve(
                tries === 1 + Math.floor(LOCK_LOST_GRACE_MS / POLL_MS) ? SOCKET : null,
            )
        })
        expect(await startApp(TARGET, USER_DATA, deps)).toBe(SOCKET)
        expect(deps.spawn).toHaveBeenCalledOnce()
    })

    it('fails after two starts that each exit without serving', async () => {
        const deps = fakeDeps()
        vi.mocked(deps.spawn).mockImplementation(() => {
            const child = new FakeChild(100 + deps.children.length)
            deps.children.push(child)
            queueMicrotask(() => child.emit('exit', 1))
            return child
        })

        const err = await failure(() => startApp(TARGET, USER_DATA, deps))

        expect(err.message).toBe(`two weeks did not start. See ${DEV_LOG}`)
        expect(err.exitCode).toBe(3)
        expect(err.kind).toBe('unreachable')
        expect(deps.spawn).toHaveBeenCalledTimes(2)
        expect(deps.files.has(MARKER)).toBe(false)
    })

    it('fails without a second start when the app runs past the timeout without serving', async () => {
        const deps = fakeDeps()
        const at = deps.clock.now

        const err = await failure(() => startApp(TARGET, USER_DATA, deps))

        expect(err.message).toBe(`two weeks did not start. See ${DEV_LOG}`)
        expect(deps.spawn).toHaveBeenCalledOnce()
        expect(deps.clock.now).toBeGreaterThanOrEqual(at + START_TIMEOUT_MS)
        expect(deps.clock.now).toBeLessThan(at + START_TIMEOUT_MS + POLL_MS)
        expect(deps.files.has(MARKER)).toBe(false)
    })
})
