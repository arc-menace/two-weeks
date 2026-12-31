// Starting the app from the CLI, with the process, files and clock faked: the lock race
// with an app that is just quitting, the retry, and the marker that makes a second CLI
// wait on a start instead of racing it. No app is ever spawned here.
import { EventEmitter } from 'node:events'
import type net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
    CliError,
    DEV_LOG,
    LOCK_LOST_GRACE_MS,
    POLL_MS,
    START_DEPS,
    START_TIMEOUT_MS,
    installedApp,
    launcherFor,
    pollSocket,
    spawnDevApp,
    spawnInstalledApp,
    startApp,
    type Launcher,
    type StartDeps,
} from '../../../src/cli/connection'
import { packagedLogFile, startingFile } from '../../../src/rpc/paths'
import { CLI_START_FLAG } from '../../../src/rpc/protocol'

const USER_DATA = path.join('fake', 'userData')
const MARKER = startingFile(USER_DATA)
const TARGET = 'fake-socket'
const SOCKET = { fake: 'socket' } as unknown as net.Socket
const LAUNCHER: Launcher = { spawn: (deps) => deps.spawn('app', [], {}), log: 'the.log' }

afterEach(() => {
    vi.unstubAllEnvs()
})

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
            createText: vi.fn((file: string, text: string) => {
                if (files.has(file)) return false
                files.set(file, text)
                return true
            }),
            remove: vi.fn((file: string) => void files.delete(file)),
            mkdir: vi.fn(),
            openLog: vi.fn(() => 7),
            exists: vi.fn((file: string) => files.has(file) || !file.includes('.json')),
            list: vi.fn(() => []),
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
        const child = spawnDevApp(deps, 'linux') as unknown as FakeChild
        expect(deps.fs.mkdir).toHaveBeenCalledWith(path.dirname(DEV_LOG))
        expect(deps.fs.openLog).toHaveBeenCalledWith(DEV_LOG)
        expect(deps.spawn).toHaveBeenCalledExactlyOnceWith(
            process.execPath,
            [expect.stringMatching(/electron-forge-start\.js$/), '--', CLI_START_FLAG],
            expect.objectContaining({
                detached: true,
                stdio: ['ignore', 7, 7],
                windowsHide: true,
                cwd: expect.any(String) as string,
            }),
        )
        expect(child.unref).toHaveBeenCalledOnce()
    })

    it('runs forge through a process with a hidden console on Windows, so its workers open none', () => {
        const deps = fakeDeps()
        spawnDevApp(deps, 'win32')
        const [command, args] = vi.mocked(deps.spawn).mock.calls[0]!
        expect(command).toBe(process.execPath)
        expect(args).toEqual([
            '-e',
            expect.stringContaining('windowsHide: true'),
            expect.stringMatching(/electron-forge-start\.js$/),
            ...['--', CLI_START_FLAG],
        ])
    })
})

describe('spawnInstalledApp', () => {
    const MAC_CLI = '/Applications/two-weeks.app/Contents/Resources/cli/two-weeks'

    it('finds the app from resources/cli/ on each platform', () => {
        expect(installedApp(MAC_CLI, 'darwin')).toBe(
            '/Applications/two-weeks.app/Contents/MacOS/two-weeks',
        )
        expect(installedApp('/usr/lib/two-weeks/resources/cli/two-weeks', 'linux')).toBe(
            '/usr/lib/two-weeks/two-weeks',
        )
        const windows = 'C:\\Users\\a b\\AppData\\Local\\two_weeks\\app-1.0.0'
        expect(installedApp(`${windows}\\resources\\cli\\two-weeks.exe`, 'win32')).toBe(
            `${windows}\\two-weeks.exe`,
        )
    })

    it("runs the app's binary headless and detached, outside the caller's folder", () => {
        const deps = fakeDeps()
        const cli = '/usr/lib/two-weeks/resources/cli/two-weeks'
        const child = spawnInstalledApp(deps, cli, 'linux') as unknown as FakeChild
        expect(deps.spawn).toHaveBeenCalledExactlyOnceWith(
            '/usr/lib/two-weeks/two-weeks',
            [CLI_START_FLAG],
            { cwd: os.homedir(), detached: true, stdio: 'ignore' },
        )
        expect(child.unref).toHaveBeenCalledOnce()
    })

    it('goes through open on macOS, waiting on a new instance in the background', () => {
        const deps = fakeDeps()
        spawnInstalledApp(deps, MAC_CLI, 'darwin')
        const [command, args] = vi.mocked(deps.spawn).mock.calls[0]!
        expect(command).toBe('/usr/bin/open')
        expect(args).toEqual([
            ...['-W', '-n', '-g', '-j'],
            ...['/Applications/two-weeks.app', '--args', CLI_START_FLAG],
        ])
    })

    it("starts the newest version on Windows, so an old CLI can't bring back an app since updated", () => {
        const root = 'C:\\Local\\two_weeks'
        const cli = `${root}\\app-1.0.0-beta5\\resources\\cli\\two-weeks.exe`
        const deps = fakeDeps()
        // 1.1.0 is still being unpacked
        vi.mocked(deps.fs.list).mockReturnValue([
            ...['app-1.0.0', 'app-1.0.0-beta5', 'app-1.0.0-beta6', 'app-1.1.0'],
            ...['packages', 'Update.exe'],
        ])
        vi.mocked(deps.fs.exists).mockImplementation((file) => !file.includes('app-1.1.0'))
        spawnInstalledApp(deps, cli, 'win32')
        expect(deps.fs.list).toHaveBeenCalledWith(root)
        expect(vi.mocked(deps.spawn).mock.calls[0]![0]).toBe(`${root}\\app-1.0.0\\two-weeks.exe`)
    })

    it('starts the newest version from the copy on PATH, in bin beside the versions', () => {
        const root = 'C:\\Local\\two_weeks'
        const deps = fakeDeps()
        vi.mocked(deps.fs.list).mockReturnValue(['app-1.0.0-beta6', 'app-1.0.0', 'bin'])
        for (const name of ['two-weeks', 'tw'])
            spawnInstalledApp(deps, `${root}\\bin\\${name}.exe`, 'win32')
        expect(vi.mocked(deps.fs.list).mock.calls).toEqual([[root], [root]])
        for (const [command] of vi.mocked(deps.spawn).mock.calls)
            expect(command).toBe(`${root}\\app-1.0.0\\two-weeks.exe`)
    })

    it('starts nothing when there is no app around it', async () => {
        const deps = fakeDeps()
        vi.mocked(deps.fs.exists).mockReturnValue(false)
        const err = await failure(() =>
            Promise.resolve().then(() => spawnInstalledApp(deps, '/tmp/x/cli/two-weeks', 'linux')),
        )
        expect(err.message).toBe('two weeks is missing from /tmp/two-weeks')
        expect(err.kind).toBe('unreachable')
        expect(deps.spawn).not.toHaveBeenCalled()
    })
})

describe('launcherFor', () => {
    it('starts the dev app from source, and the install only from the shipped CLI', async () => {
        vi.stubEnv('TWOWEEKS_USER_DATA', '')
        expect(launcherFor('dev', TARGET, USER_DATA, false).log).toBe(DEV_LOG)
        expect(launcherFor('packaged', TARGET, USER_DATA, true).log).toBe(
            packagedLogFile(USER_DATA),
        )
        const err = await failure(() =>
            Promise.resolve().then(() => launcherFor('packaged', TARGET, USER_DATA, false)),
        )
        expect(err.message).toBe(
            'two weeks is not running. Open it first; a CLI run from source cannot start the installed app.',
        )
        expect(err.exitCode).toBe(3)
    })

    it('starts nothing under a test override', async () => {
        vi.stubEnv('TWOWEEKS_USER_DATA', USER_DATA)
        const err = await failure(() =>
            Promise.resolve().then(() => launcherFor('packaged', TARGET, USER_DATA, true)),
        )
        expect(err.message).toBe(`Nothing is serving ${TARGET}`)
    })
})

describe('startApp', () => {
    it('spawns the app, marks the start while it runs and clears the mark once it answers', async () => {
        const deps = fakeDeps()
        let markedWhilePolling: string | undefined
        vi.mocked(deps.tryConnect).mockImplementation(() => {
            markedWhilePolling = deps.files.get(MARKER) ?? markedWhilePolling
            return Promise.resolve(
                vi.mocked(deps.tryConnect).mock.calls.length === 3 ? SOCKET : null,
            )
        })
        const at = deps.clock.now

        expect(await startApp(TARGET, USER_DATA, LAUNCHER, deps)).toBe(SOCKET)

        expect(deps.spawn).toHaveBeenCalledOnce()
        expect(deps.fs.mkdir).toHaveBeenCalledWith(USER_DATA)
        expect(JSON.parse(markedWhilePolling!)).toEqual({ pid: 100, at })
        expect(deps.files.has(MARKER)).toBe(false)
    })

    it('claims the start before spawning, so of two CLIs at once only one starts the app', async () => {
        const first = fakeDeps((_now, tries) => tries >= 3)
        const second: Fake = { ...first, spawn: vi.fn() }
        first.alive.add(process.pid).add(100)
        vi.mocked(first.spawn).mockImplementation(() => {
            expect(JSON.parse(first.files.get(MARKER)!)).toMatchObject({ pid: process.pid })
            return new FakeChild(100)
        })

        const sockets = await Promise.all([
            startApp(TARGET, USER_DATA, LAUNCHER, first),
            startApp(TARGET, USER_DATA, LAUNCHER, second),
        ])

        expect(sockets).toEqual([SOCKET, SOCKET])
        expect(first.spawn).toHaveBeenCalledOnce()
        expect(second.spawn).not.toHaveBeenCalled()
    })

    it("keeps a claim another CLI makes while this one is clearing a dead CLI's marker", async () => {
        const deps = fakeDeps((_now, tries) => tries >= 2)
        const live = JSON.stringify({ pid: 555, at: deps.clock.now })
        deps.alive.add(555)
        deps.files.set(MARKER, JSON.stringify({ pid: 556, at: deps.clock.now }))
        // The other CLI replaces the dead marker once this one has judged it, before it is alone
        const create = vi.mocked(deps.fs.createText).getMockImplementation()!
        vi.mocked(deps.fs.createText).mockImplementation((file, text) => {
            if (file !== MARKER) deps.files.set(MARKER, live)
            return create(file, text)
        })
        expect(await startApp(TARGET, USER_DATA, LAUNCHER, deps)).toBe(SOCKET)
        expect(deps.spawn).not.toHaveBeenCalled()
        expect([...deps.files]).toEqual([[MARKER, live]])
    })

    it("doesn't start a second app when another CLI finishes clearing first", async () => {
        const deps = fakeDeps((_now, tries) => tries >= 2)
        const guard = `${MARKER}.clearing`
        const live = JSON.stringify({ pid: 555, at: deps.clock.now })
        deps.alive.add(555)
        deps.files.set(MARKER, JSON.stringify({ pid: 556, at: deps.clock.now }))
        // The other CLI holds the guard, then has let it go and claimed the start by the next look
        const create = vi.mocked(deps.fs.createText).getMockImplementation()!
        vi.mocked(deps.fs.createText).mockImplementation((file, text) => {
            if (file !== guard) return create(file, text)
            deps.files.set(MARKER, live)
            return false
        })
        // The real one: what it does with a missing file is the point
        vi.mocked(deps.fs.remove).mockImplementation(START_DEPS.fs.remove)
        expect(await startApp(TARGET, USER_DATA, LAUNCHER, deps)).toBe(SOCKET)
        expect(deps.fs.remove).toHaveBeenCalledWith(guard)
        expect(deps.spawn).not.toHaveBeenCalled()
    })

    it('clears a dead CLI that was itself clearing a marker', async () => {
        const deps = fakeDeps((_now, tries) => tries >= 6)
        const dead = JSON.stringify({ pid: 556, at: deps.clock.now })
        deps.files.set(MARKER, dead).set(`${MARKER}.clearing`, dead)
        await startApp(TARGET, USER_DATA, LAUNCHER, deps)
        expect(deps.spawn).toHaveBeenCalledOnce()
        expect(deps.files.size).toBe(0)
    })

    it('says why at once when the app cannot be spawned', async () => {
        const deps = fakeDeps()
        vi.mocked(deps.spawn).mockImplementation(() => {
            const child = new FakeChild(undefined)
            queueMicrotask(() => child.emit('error', new Error('spawn EACCES')))
            return child
        })
        const err = await failure(() => startApp(TARGET, USER_DATA, LAUNCHER, deps))
        expect(err.message).toBe('two weeks could not be started: spawn EACCES')
        expect(err.exitCode).toBe(3)
        expect(deps.spawn).toHaveBeenCalledOnce()
        expect(deps.files.has(MARKER)).toBe(false)
    })

    it('waits when another CLI claims the start between the look and the claim', async () => {
        const deps = fakeDeps((_now, tries) => tries === 2)
        deps.alive.add(555)
        vi.mocked(deps.fs.createText).mockImplementation(() => {
            deps.files.set(MARKER, JSON.stringify({ pid: 555, at: deps.clock.now }))
            return false
        })
        expect(await startApp(TARGET, USER_DATA, LAUNCHER, deps)).toBe(SOCKET)
        expect(deps.spawn).not.toHaveBeenCalled()
    })

    it('uses an app that came up just before the claim', async () => {
        const deps = fakeDeps((_now, tries) => tries === 1)
        expect(await startApp(TARGET, USER_DATA, LAUNCHER, deps)).toBe(SOCKET)
        expect(deps.spawn).not.toHaveBeenCalled()
        expect(deps.files.has(MARKER)).toBe(false)
    })

    it('gives the claim up when the spawn throws', async () => {
        const deps = fakeDeps()
        const launcher: Launcher = {
            log: '',
            spawn: () => {
                throw new CliError('no app')
            },
        }
        const err = await failure(() => startApp(TARGET, USER_DATA, launcher, deps))
        expect(err.message).toBe('no app')
        expect(deps.files.has(MARKER)).toBe(false)
    })

    it('still starts when the marker cannot be written', async () => {
        const deps = fakeDeps((_now, tries) => tries === 2)
        const denied = () => {
            throw new Error('EACCES')
        }
        vi.mocked(deps.fs.createText).mockImplementation(denied)
        vi.mocked(deps.fs.writeText).mockImplementation(denied)
        expect(await startApp(TARGET, USER_DATA, LAUNCHER, deps)).toBe(SOCKET)
    })

    it("leaves another CLI's marker in place", async () => {
        const deps = fakeDeps((_now, tries) => tries === 2)
        const theirs = JSON.stringify({ pid: 999, at: deps.clock.now })
        vi.mocked(deps.fs.writeText).mockImplementation(() => void deps.files.set(MARKER, theirs))
        await startApp(TARGET, USER_DATA, LAUNCHER, deps)
        expect(deps.files.get(MARKER)).toBe(theirs)
        expect(deps.fs.remove).not.toHaveBeenCalled()
    })

    it('waits on a start another CLI made instead of spawning a second app', async () => {
        const deps = fakeDeps((_now, tries) => tries === 4)
        deps.alive.add(555)
        deps.files.set(MARKER, JSON.stringify({ pid: 555, at: deps.clock.now - 1_000 }))

        expect(await startApp(TARGET, USER_DATA, LAUNCHER, deps)).toBe(SOCKET)

        expect(deps.spawn).not.toHaveBeenCalled()
        expect(deps.kill).toHaveBeenCalledWith(555, 0)
        // Theirs to clear, not this CLI's.
        expect(deps.files.has(MARKER)).toBe(true)
    })

    it("counts a start whose process this user can't signal as alive", async () => {
        const deps = fakeDeps((_now, tries) => tries === 2)
        vi.mocked(deps.kill).mockImplementation(() => {
            throw Object.assign(new Error('EPERM'), { code: 'EPERM' })
        })
        deps.files.set(MARKER, JSON.stringify({ pid: 555, at: deps.clock.now }))
        await startApp(TARGET, USER_DATA, LAUNCHER, deps)
        expect(deps.spawn).not.toHaveBeenCalled()
    })

    it('spawns its own once the other start dies without serving', async () => {
        const deps = fakeDeps((_now, tries) => tries === 5)
        deps.alive.add(555)
        deps.files.set(MARKER, JSON.stringify({ pid: 555, at: deps.clock.now }))
        vi.mocked(deps.sleep).mockImplementation((ms: number) => {
            deps.clock.now += ms
            deps.alive.delete(555)
            return Promise.resolve()
        })

        expect(await startApp(TARGET, USER_DATA, LAUNCHER, deps)).toBe(SOCKET)
        expect(deps.spawn).toHaveBeenCalledOnce()
    })

    it("ignores another CLI's start older than the start timeout, or whose process is gone", async () => {
        for (const record of [
            { pid: 555, at: 1_000_000 - START_TIMEOUT_MS },
            { pid: 556, at: 1_000_000 },
        ]) {
            const deps = fakeDeps((_now, tries) => tries === 3)
            deps.alive.add(555)
            deps.files.set(MARKER, JSON.stringify(record))
            await startApp(TARGET, USER_DATA, LAUNCHER, deps)
            expect(deps.spawn).toHaveBeenCalledOnce()
        }
    })

    it('ignores a marker that is not JSON', async () => {
        const deps = fakeDeps((_now, tries) => tries === 3)
        deps.files.set(MARKER, '{broken')
        await startApp(TARGET, USER_DATA, LAUNCHER, deps)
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

        expect(await startApp(TARGET, USER_DATA, LAUNCHER, deps)).toBe(SOCKET)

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
            if (tries === 2) deps.children[0]!.emit('exit', 0)
            return Promise.resolve(
                tries === 2 + Math.floor(LOCK_LOST_GRACE_MS / POLL_MS) ? SOCKET : null,
            )
        })
        expect(await startApp(TARGET, USER_DATA, LAUNCHER, deps)).toBe(SOCKET)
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

        const err = await failure(() => startApp(TARGET, USER_DATA, LAUNCHER, deps))

        expect(err.message).toBe(`two weeks did not start. See ${LAUNCHER.log}`)
        expect(err.exitCode).toBe(3)
        expect(err.kind).toBe('unreachable')
        expect(deps.spawn).toHaveBeenCalledTimes(2)
        expect(deps.files.has(MARKER)).toBe(false)
    })

    it('fails without a second start when the app runs past the timeout without serving', async () => {
        const deps = fakeDeps()
        const at = deps.clock.now

        const err = await failure(() => startApp(TARGET, USER_DATA, LAUNCHER, deps))

        expect(err.message).toBe(`two weeks did not start. See ${LAUNCHER.log}`)
        expect(deps.spawn).toHaveBeenCalledOnce()
        expect(deps.clock.now).toBeGreaterThanOrEqual(at + START_TIMEOUT_MS)
        expect(deps.clock.now).toBeLessThan(at + START_TIMEOUT_MS + POLL_MS)
        expect(deps.files.has(MARKER)).toBe(false)
    })
})
