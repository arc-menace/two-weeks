// Talks to the running app over its socket, starting it headless when nothing
// answers. See docs/cli.md.
import net from 'node:net'
import { spawn, type SpawnOptions } from 'node:child_process'
import {
    existsSync,
    linkSync,
    mkdirSync,
    openSync,
    readdirSync,
    readFileSync,
    realpathSync,
    renameSync,
    rmSync,
    writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { DataChannel, SocketChannel } from '../main/ipc/channels'
import type { IpcContract, SocketContract } from '../shared/ipcContract'
import {
    decode,
    CLI_START_FLAG,
    encode,
    lineSplitter,
    type AppStatus,
    type RateLimitDetails,
    type RpcBuild,
    type RpcClient,
    type RpcErrorKind,
    type RpcResponse,
} from '../rpc/protocol'
import {
    lastExitFile,
    packagedLogFile,
    socketPath,
    startingFile,
    tokenFile,
    userDataDir,
    userDataOverride,
    type AppFlavor,
    type LastExit,
} from '../rpc/paths'
import { isNewerVersion } from '../shared/appUpdate'
import { SHIPPED_VERSION } from './build'

/** Every channel the socket serves, by name. */
type SocketServed = Pick<IpcContract, DataChannel> & SocketContract

/** Exit codes: 1 a command failed, 2 bad usage, 3 the app couldn't be reached. */
export class CliError extends Error {
    constructor(
        message: string,
        readonly exitCode = 1,
        readonly kind: RpcErrorKind | 'usage' | 'unreachable' | 'command' = 'command',
        /** With `rateLimited`: the site and its wait, for --json. */
        readonly details: RateLimitDetails = {},
    ) {
        super(message)
    }
}

/** Any thrown value as a CliError; an unexpected one is `internal`. */
export function failureOf(err: unknown): CliError {
    if (err instanceof CliError) return err
    return new CliError(err instanceof Error ? err.message : String(err), 1, 'internal')
}

/** The `error` of a failed `--json` envelope. */
export function errorBody(failure: CliError) {
    return { kind: failure.kind, message: failure.message, ...failure.details }
}

/** Why a call had to start the app, so the caller can say so. */
export type AppStart = {
    reason: LastExit['reason'] | 'notRunning'
    /** When it stopped, ISO; null when nothing recorded it (a crash, or never run). */
    stoppedAt: string | null
    idleMinutes: number | null
}

const BUILD: RpcBuild = SHIPPED_VERSION === null ? 'source' : 'shipped'

const CLOSED: RpcResponse = {
    id: -1,
    error: { kind: 'internal', message: 'two weeks closed the connection' },
}

export class Connection {
    /** The MCP server sets `mcp`, so the app can tell an agent's calls from a person's. */
    client: RpcClient = 'cli'
    private nextId = 1
    private closed = false
    private readonly pending = new Map<number, (response: RpcResponse) => void>()

    constructor(
        private readonly socket: net.Socket,
        private readonly token: string,
    ) {
        const split = lineSplitter((line) => {
            const response = decode(line) as RpcResponse
            this.pending.get(response.id)?.(response)
            this.pending.delete(response.id)
        })
        socket.on('data', (chunk) => {
            try {
                split(chunk)
            } catch {
                socket.destroy()
            }
        })
        // 'close' follows any error and fails what is pending.
        socket.on('error', () => {})
        socket.on('close', () => {
            this.closed = true
            for (const settle of this.pending.values()) settle(CLOSED)
            this.pending.clear()
        })
    }

    private async request(method: string, params: unknown[]): Promise<unknown> {
        const id = this.nextId++
        const response = await new Promise<RpcResponse>((resolve) => {
            if (this.closed) return resolve(CLOSED)
            this.pending.set(id, resolve)
            this.socket.write(
                encode({
                    id,
                    token: this.token,
                    method,
                    params,
                    client: this.client,
                    build: BUILD,
                }),
            )
        })
        if ('error' in response) {
            const { kind, message, host, retryAfterMs } = response.error
            const details = kind === 'rateLimited' ? { host, retryAfterMs } : {}
            throw new CliError(message, kind === 'auth' ? 3 : 1, kind, details)
        }
        return response.result
    }

    call<K extends DataChannel | SocketChannel>(
        channel: K,
        ...params: Parameters<SocketServed[K]>
    ): Promise<Awaited<ReturnType<SocketServed[K]>>> {
        // JSON sends a trailing undefined as null, which an optional non-null param refuses.
        const sent: unknown[] = [...params]
        while (sent.length && sent[sent.length - 1] === undefined) sent.pop()
        return this.request(channel, sent) as Promise<Awaited<ReturnType<SocketServed[K]>>>
    }

    /** For `two-weeks call`, which takes the channel and arguments as typed. */
    callUnchecked(method: string, params: unknown[]): Promise<unknown> {
        return this.request(method, params)
    }

    status() {
        return this.request('app:status', []) as Promise<AppStatus>
    }

    showWindow() {
        return this.request('app:showWindow', []) as Promise<null>
    }

    quit() {
        return this.request('app:quit', []) as Promise<null>
    }

    /** The picture's path on this machine. */
    easterEgg() {
        return this.request('app:easterEgg', []) as Promise<string>
    }

    close() {
        this.socket.end()
    }
}

function tryConnect(target: string): Promise<net.Socket | null> {
    return new Promise((resolve, reject) => {
        const socket = net.createConnection(target)
        socket.once('connect', () => {
            socket.removeAllListeners('error')
            resolve(socket)
        })
        socket.once('error', (err: NodeJS.ErrnoException) => {
            if (err.code === 'ENOENT' || err.code === 'ECONNREFUSED') resolve(null)
            else reject(err)
        })
    })
}

function readToken(userData: string): string {
    try {
        return readFileSync(tokenFile(userData), 'utf8').trim()
    } catch {
        throw new CliError('two weeks is running but its CLI token is missing', 3, 'unreachable')
    }
}

/** Reads and clears the record the last quit left, so it is reported once. */
export function takeLastExit(userData: string): AppStart {
    const file = lastExitFile(userData)
    try {
        const record = JSON.parse(readFileSync(file, 'utf8')) as LastExit
        rmSync(file, { force: true })
        return { reason: record.reason, stoppedAt: record.at, idleMinutes: record.idleMinutes }
    } catch {
        return { reason: 'notRunning', stoppedAt: null, idleMinutes: null }
    }
}

/** Only for the dev app; the shipped CLI is CommonJS, which has no import.meta.url. */
const REPO = SHIPPED_VERSION === null ? fileURLToPath(new URL('../..', import.meta.url)) : ''
export const DEV_LOG = path.join(REPO, 'logs', 'dev-headless.log')

/** The started app as the start watches it. */
export interface StartedApp {
    pid?: number
    once(event: 'exit', listener: () => void): unknown
    /** The process never started. */
    once(event: 'error', listener: (err: Error) => void): unknown
    unref(): void
}

/** What the app start reaches outside itself, passed in so tests can stand in for the process,
 *  the files and the clock. */
export interface StartDeps {
    spawn: (command: string, args: string[], options: SpawnOptions) => StartedApp
    fs: {
        readText: (file: string) => string
        /** Whole or not at all, so no reader sees half a file. */
        writeText: (file: string, text: string) => void
        /** As writeText, but false when the file is already there. */
        createText: (file: string, text: string) => boolean
        remove: (file: string) => void
        mkdir: (dir: string) => void
        openLog: (file: string) => number
        exists: (file: string) => boolean
        list: (dir: string) => string[]
    }
    now: () => number
    sleep: (ms: number) => Promise<unknown>
    /** `process.kill`; signal 0 only asks whether the process exists. */
    kill: (pid: number, signal: 0) => void
    tryConnect: (target: string) => Promise<net.Socket | null>
}

function createText(file: string, text: string) {
    const temp = `${file}.${process.pid}`
    writeFileSync(temp, text)
    try {
        // Unlike writing with the 'wx' flag, the name appears with its text already in it
        linkSync(temp, file)
        return true
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'EEXIST') return false
        return createInPlace(file, text)
    } finally {
        rmSync(temp, { force: true })
    }
}

/** For a disk without hard links. */
function createInPlace(file: string, text: string) {
    try {
        writeFileSync(file, text, { flag: 'wx' })
        return true
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'EEXIST') return false
        throw err
    }
}

export const START_DEPS: StartDeps = {
    spawn,
    fs: {
        readText: (file) => readFileSync(file, 'utf8'),
        writeText: (file, text) => {
            const temp = `${file}.${process.pid}`
            writeFileSync(temp, text)
            renameSync(temp, file)
        },
        createText,
        // Another CLI may have removed it first, which must not read as a failed claim
        remove: (file) => rmSync(file, { force: true }),
        mkdir: (dir) => mkdirSync(dir, { recursive: true }),
        openLog: (file) => openSync(file, 'a'),
        exists: existsSync,
        list: (dir) => readdirSync(dir),
    },
    now: () => Date.now(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    kill: (pid, signal) => process.kill(pid, signal),
    tryConnect,
}

/** Run by node -e: runs the script it is given in a hidden console and exits as it does. */
const IN_HIDDEN_CONSOLE = `require('node:child_process')
    .spawn(process.execPath, process.argv.slice(1), { stdio: 'inherit', windowsHide: true })
    .on('exit', (code) => process.exit(code ?? 1))`

/** `npm start -- --started-by-cli`, detached, logging to DEV_LOG. Forge's own entry
 *  is run with node rather than through npm, which Windows can't spawn without a shell. */
export function spawnDevApp(deps: StartDeps = START_DEPS, platform = process.platform) {
    deps.fs.mkdir(path.dirname(DEV_LOG))
    const log = deps.fs.openLog(DEV_LOG)
    const forge = path.join(REPO, 'node_modules/@electron-forge/cli/dist/electron-forge-start.js')
    // A detached process has no console on Windows, so each of Forge's Vite workers would open one on
    // screen. The process between gives them a hidden one to share.
    const hidden = platform === 'win32' ? ['-e', IN_HIDDEN_CONSOLE] : []
    const child = deps.spawn(process.execPath, [...hidden, forge, '--', CLI_START_FLAG], {
        cwd: REPO,
        detached: true,
        stdio: ['ignore', log, log],
        windowsHide: true,
    })
    child.unref()
    return child
}

/** Whether it is Windows' copy on PATH, in `bin` beside the `app-<version>` folders (main/commandLine/). */
const isInBin = (cliExe: string) =>
    path.win32.basename(path.win32.dirname(cliExe)).toLowerCase() === 'bin'

/** The binary of the app that an executable in its resources/cli/ belongs to. */
export function installedApp(cliExe: string, platform: NodeJS.Platform): string {
    const p = platform === 'win32' ? path.win32 : path.posix
    const parent = p.resolve(cliExe, '..', '..', '..')
    if (platform === 'darwin') return p.join(parent, 'MacOS', 'two-weeks')
    return p.join(parent, platform === 'win32' ? 'two-weeks.exe' : 'two-weeks')
}

/** On Windows an update installs beside the old version, in `app-<version>`, and a CLI from the old one may
 *  still be running or be what an agent has saved. Starting the old app again would open a database the new
 *  one has migrated, so this picks the newest. Elsewhere an update replaces the app where it is. */
function newestInstalled(cliExe: string, platform: NodeJS.Platform, deps: StartDeps): string {
    const { win32 } = path
    const binary = installedApp(cliExe, platform)
    if (platform !== 'win32') return binary
    const inBin = isInBin(cliExe)
    const folder = win32.basename(win32.dirname(binary))
    if (!inBin && !folder.startsWith('app-')) return binary
    const root = inBin ? win32.resolve(cliExe, '..', '..') : win32.resolve(binary, '..', '..')
    const inFolder = (name: string) => win32.join(root, name, 'two-weeks.exe')
    const version = (name: string) => name.slice('app-'.length)
    const installed = deps.fs
        .list(root)
        .filter((name) => name.startsWith('app-') && deps.fs.exists(inFolder(name)))
    const newest = installed.reduce(
        (best, name) => (isNewerVersion(version(name), version(best)) ? name : best),
        inBin ? (installed[0] ?? 'app') : folder,
    )
    return inFolder(newest)
}

/** Through any link on PATH, since the app is found from where the CLI really is. */
function ownPath() {
    try {
        return realpathSync(process.execPath)
    } catch {
        // `two-weeks mcp` still runs after Settings takes its command away; the app is found from the old path
        return process.execPath
    }
}

/** Starts the app this CLI ships in, headless. The app keeps its own log. */
export function spawnInstalledApp(
    deps: StartDeps,
    cliExe = ownPath(),
    platform = process.platform,
) {
    const binary = newestInstalled(cliExe, platform, deps)
    if (!deps.fs.exists(binary)) {
        throw new CliError(`two weeks is missing from ${binary}`, 3, 'unreachable')
    }
    // Not the caller's folder, which Windows would keep locked while the app runs. No windowsHide: Windows
    // would apply it to the first window the app opens later, and that window would never show.
    const options: SpawnOptions = { cwd: os.homedir(), detached: true, stdio: 'ignore' }
    const child =
        platform === 'darwin'
            ? deps.spawn('/usr/bin/open', openArgs(binary), options)
            : deps.spawn(binary, [CLI_START_FLAG], options)
    child.unref()
    return child
}

/** macOS starts the app through `open`: spawned directly, its file access would count as that of whatever
 *  ran the CLI (Terminal, a browser). -W keeps `open` alive as long as the app, so its exit is the app's;
 *  -n lets a start that loses the lock exit instead of surfacing the running app's window. */
function openArgs(binary: string) {
    const bundle = path.posix.resolve(binary, '..', '..', '..')
    return ['-W', '-n', '-g', '-j', bundle, '--args', CLI_START_FLAG]
}

/** How to start an app, and the log to point at when it doesn't come up. */
export type Launcher = { spawn: (deps: StartDeps) => StartedApp; log: string }

/** Dev builds compile main and boot Vite first, so this is generous. */
export const START_TIMEOUT_MS = 90_000
/** How long to keep polling once the started app exits, for an app that holds
 *  the lock but is still starting up. */
export const LOCK_LOST_GRACE_MS = 15_000
/** Between tries at the socket while the app starts. */
export const POLL_MS = 300

/** Throws when this CLI can't start the app: under a test override, or run from source against an
 *  install, which must not fall through to starting the dev app. */
export function launcherFor(
    flavor: AppFlavor,
    target: string,
    userData: string,
    shipped = SHIPPED_VERSION !== null,
): Launcher {
    if (userDataOverride()) {
        throw new CliError(`Nothing is serving ${target}`, 3, 'unreachable')
    }
    if (flavor === 'dev') return { spawn: spawnDevApp, log: DEV_LOG }
    if (shipped) {
        return { spawn: (deps) => spawnInstalledApp(deps), log: packagedLogFile(userData) }
    }
    throw new CliError(
        'two weeks is not running. Open it first; a CLI run from source cannot start the installed app.',
        3,
        'unreachable',
    )
}

type Starting = { pid: number; at: number }

function isAlive(pid: number, deps: StartDeps) {
    try {
        deps.kill(pid, 0)
        return true
    } catch (err) {
        return (err as NodeJS.ErrnoException).code === 'EPERM'
    }
}

/** Whether the CLI that wrote `marker` may still be at it: its process alive, inside START_TIMEOUT_MS. */
function isLive(marker: string, deps: StartDeps): boolean {
    try {
        const record = JSON.parse(deps.fs.readText(marker)) as Starting
        return deps.now() - record.at < START_TIMEOUT_MS && isAlive(record.pid, deps)
    } catch {
        return false
    }
}

/** Takes the start for this CLI, or returns false while another has it. Before the spawn, since two apps
 *  launched together can both get past the single instance lock and open the same database. */
function claimStart(userData: string, deps: StartDeps): boolean {
    const marker = startingFile(userData)
    const mine = JSON.stringify({ pid: process.pid, at: deps.now() } satisfies Starting)
    try {
        deps.fs.mkdir(userData)
        if (deps.fs.createText(marker, mine)) return true
        if (!isLive(marker, deps)) clearStaleMarker(marker, mine, deps)
        return false
    } catch {
        // Only costs a second CLI its wait.
        return true
    }
}

/** Removes a marker a dead CLI left. One CLI at a time, looking again once it is alone: otherwise a slower
 *  one could remove the claim that a faster one had just put in the stale marker's place. */
function clearStaleMarker(marker: string, mine: string, deps: StartDeps) {
    const guard = `${marker}.clearing`
    if (!deps.fs.createText(guard, mine)) {
        if (!isLive(guard, deps)) deps.fs.remove(guard)
        return
    }
    try {
        if (deps.fs.exists(marker) && !isLive(marker, deps)) deps.fs.remove(marker)
    } finally {
        deps.fs.remove(guard)
    }
}

/** Polls until the socket answers, the deadline passes or `giveUp` says so. */
export async function pollSocket(
    target: string,
    deadline: number,
    giveUp: () => boolean,
    deps: StartDeps = START_DEPS,
) {
    while (deps.now() < deadline) {
        const socket = await deps.tryConnect(target)
        if (socket || giveUp()) return socket
        await deps.sleep(POLL_MS)
    }
    return null
}

export async function startApp(
    target: string,
    userData: string,
    launcher: Launcher,
    deps: StartDeps = START_DEPS,
): Promise<net.Socket> {
    const marker = startingFile(userData)
    // Two tries: a start can lose the single instance lock to an app that is
    // just then quitting, and exit without ever serving.
    for (let attempt = 0; attempt < 2; attempt++) {
        while (!claimStart(userData, deps)) {
            const deadline = deps.now() + START_TIMEOUT_MS
            const over = () => !isLive(marker, deps)
            const socket = await pollSocket(target, deadline, over, deps)
            if (socket) return socket
        }
        const at = deps.now()
        let pid = process.pid
        // Another CLI's start may have come up, and its marker gone, since the last look
        const running = await deps.tryConnect(target)
        if (running) {
            clearStartMarker(marker, pid, deps)
            return running
        }
        let child: StartedApp
        try {
            child = launcher.spawn(deps)
        } catch (err) {
            clearStartMarker(marker, pid, deps)
            throw err
        }
        try {
            // The app's own pid from here on, so the start still counts if this CLI is killed
            if (child.pid) {
                deps.fs.writeText(marker, JSON.stringify({ pid: child.pid, at } satisfies Starting))
                pid = child.pid
            }
        } catch {
            // The claim above still stands.
        }
        let exitedAt = 0
        const failed: Error[] = []
        child.once('exit', () => (exitedAt = deps.now()))
        child.once('error', (err) => failed.push(err))
        try {
            const socket = await pollSocket(
                target,
                at + START_TIMEOUT_MS,
                () =>
                    failed.length > 0 ||
                    (exitedAt > 0 && deps.now() - exitedAt > LOCK_LOST_GRACE_MS),
                deps,
            )
            if (socket) return socket
        } finally {
            clearStartMarker(marker, pid, deps)
        }
        if (failed[0]) {
            const reason = failed[0].message
            throw new CliError(`two weeks could not be started: ${reason}`, 3, 'unreachable')
        }
        if (!exitedAt) break
    }
    throw new CliError(`two weeks did not start. See ${launcher.log}`, 3, 'unreachable')
}

function clearStartMarker(marker: string, pid: number, deps: StartDeps) {
    try {
        if ((JSON.parse(deps.fs.readText(marker)) as Starting).pid === pid) deps.fs.remove(marker)
    } catch {
        // Gone already, or another CLI's.
    }
}

export type Connected = { connection: Connection; started: AppStart | null }

/**
 * Connects to the app. With `start`, an app that isn't running is started
 * headless first and `started` says why it wasn't; without, resolves null.
 */
export async function connect(flavor: AppFlavor, start: true): Promise<Connected>
export async function connect(flavor: AppFlavor, start: false): Promise<Connected | null>
export async function connect(flavor: AppFlavor, start: boolean): Promise<Connected | null> {
    const userData = userDataDir(flavor, REPO)
    const target = socketPath(userData)
    let socket = await tryConnect(target)
    let started: AppStart | null = null
    if (!socket) {
        if (!start) return null
        const launcher = launcherFor(flavor, target, userData)
        started = takeLastExit(userData)
        socket = await startApp(target, userData, launcher)
    }
    try {
        return { connection: new Connection(socket, readToken(userData)), started }
    } catch (err) {
        socket.destroy()
        throw err
    }
}

/** The last quit's record, without clearing it. */
export function peekLastExit(flavor: AppFlavor): LastExit | null {
    try {
        return JSON.parse(readFileSync(lastExitFile(userDataDir(flavor, REPO)), 'utf8')) as LastExit
    } catch {
        return null
    }
}
