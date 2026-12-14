// Talks to the running app over its socket, starting it headless when nothing
// answers. See docs/cli.md.
import net from 'node:net'
import { spawn, type SpawnOptions } from 'node:child_process'
import { mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { DataChannel, SocketChannel } from '../main/ipc/channels'
import type { IpcContract, SocketContract } from '../shared/ipcContract'
import {
    decode,
    encode,
    lineSplitter,
    type AppStatus,
    type RateLimitDetails,
    type RpcClient,
    type RpcErrorKind,
    type RpcResponse,
} from '../rpc/protocol'
import {
    lastExitFile,
    socketPath,
    startingFile,
    tokenFile,
    userDataDir,
    userDataOverride,
    type AppFlavor,
    type LastExit,
} from '../rpc/paths'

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
                encode({ id, token: this.token, method, params, client: this.client }),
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

const REPO = fileURLToPath(new URL('../..', import.meta.url))
export const DEV_LOG = path.join(REPO, 'logs', 'dev-headless.log')

/** The started app as the start watches it. */
export interface StartedApp {
    pid?: number
    once(event: 'exit', listener: () => void): unknown
    unref(): void
}

/** What the app start reaches outside itself, passed in so tests can stand in for the process,
 *  the files and the clock. */
export interface StartDeps {
    spawn: (command: string, args: string[], options: SpawnOptions) => StartedApp
    fs: {
        readText: (file: string) => string
        writeText: (file: string, text: string) => void
        remove: (file: string) => void
        mkdir: (dir: string) => void
        openLog: (file: string) => number
    }
    now: () => number
    sleep: (ms: number) => Promise<unknown>
    /** `process.kill`; signal 0 only asks whether the process exists. */
    kill: (pid: number, signal: 0) => void
    tryConnect: (target: string) => Promise<net.Socket | null>
}

export const START_DEPS: StartDeps = {
    spawn,
    fs: {
        readText: (file) => readFileSync(file, 'utf8'),
        writeText: (file, text) => writeFileSync(file, text),
        remove: (file) => rmSync(file),
        mkdir: (dir) => mkdirSync(dir, { recursive: true }),
        openLog: (file) => openSync(file, 'a'),
    },
    now: () => Date.now(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    kill: (pid, signal) => process.kill(pid, signal),
    tryConnect,
}

/** `npm start -- --headless`, detached, logging to DEV_LOG. Forge's own entry
 *  is run with node rather than through npm, which Windows can't spawn without a shell. */
export function spawnDevApp(deps: StartDeps = START_DEPS) {
    deps.fs.mkdir(path.dirname(DEV_LOG))
    const log = deps.fs.openLog(DEV_LOG)
    const forge = path.join(REPO, 'node_modules/@electron-forge/cli/dist/electron-forge-start.js')
    const child = deps.spawn(process.execPath, [forge, '--', '--headless'], {
        cwd: REPO,
        detached: true,
        stdio: ['ignore', log, log],
        windowsHide: true,
    })
    child.unref()
    return child
}

/** Dev builds compile main and boot Vite first, so this is generous. */
export const START_TIMEOUT_MS = 90_000
/** How long to keep polling once the started app exits, for an app that holds
 *  the lock but is still starting up. */
export const LOCK_LOST_GRACE_MS = 15_000
/** Between tries at the socket while the app starts. */
export const POLL_MS = 300

/** Throws when this CLI can't start the app: under a test override, or for an install (sc-235). */
function assertCanStart(flavor: AppFlavor, target: string) {
    if (userDataOverride()) {
        throw new CliError(`Nothing is serving ${target}`, 3, 'unreachable')
    }
    if (flavor === 'packaged') {
        throw new CliError(
            'two weeks is not running. Open it first; the CLI cannot start the installed app yet.',
            3,
            'unreachable',
        )
    }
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

/** Another CLI's start that may still come up: its process alive, inside START_TIMEOUT_MS. */
function startInProgress(userData: string, deps: StartDeps): boolean {
    try {
        const record = JSON.parse(deps.fs.readText(startingFile(userData))) as Starting
        return deps.now() - record.at < START_TIMEOUT_MS && isAlive(record.pid, deps)
    } catch {
        return false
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
    deps: StartDeps = START_DEPS,
): Promise<net.Socket> {
    // Waits for a start another CLI made rather than racing it for the lock,
    // which would cost a second dev build and could outlast the grace below.
    if (startInProgress(userData, deps)) {
        const deadline = deps.now() + START_TIMEOUT_MS
        const socket = await pollSocket(
            target,
            deadline,
            () => !startInProgress(userData, deps),
            deps,
        )
        if (socket) return socket
    }

    const marker = startingFile(userData)
    // Two tries: a start can lose the single instance lock to an app that is
    // just then quitting, and exit without ever serving.
    for (let attempt = 0; attempt < 2; attempt++) {
        const child = spawnDevApp(deps)
        const mine: Starting = { pid: child.pid ?? 0, at: deps.now() }
        try {
            deps.fs.mkdir(userData)
            deps.fs.writeText(marker, JSON.stringify(mine))
        } catch {
            // Only costs a second CLI its wait.
        }
        let exitedAt = 0
        child.once('exit', () => (exitedAt = deps.now()))
        try {
            const socket = await pollSocket(
                target,
                mine.at + START_TIMEOUT_MS,
                () => exitedAt > 0 && deps.now() - exitedAt > LOCK_LOST_GRACE_MS,
                deps,
            )
            if (socket) return socket
        } finally {
            clearStartMarker(marker, mine.pid, deps)
        }
        if (!exitedAt) break
    }
    throw new CliError(`two weeks did not start. See ${DEV_LOG}`, 3, 'unreachable')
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
        assertCanStart(flavor, target)
        started = takeLastExit(userData)
        socket = await startApp(target, userData)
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
