// The CLI socket in main: the data and socket-only channels from main/ipc/channels.ts
// plus the app:* methods main answers through `hooks`. Electron-free so a test can run
// it against a test database.
import net from 'node:net'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { rmSync, writeFileSync } from 'node:fs'
import {
    dataHandlers,
    isDataChannel,
    isSocketChannel,
    safeError,
    socketHandlers,
    type DataChannel,
    type SocketChannel,
} from '../main/ipc/channels'
import { checkParams } from '../main/ipc/params'
import { AppError } from '../main/handlers/shared'
import { RateLimitedError } from '../main/http'
import { asOutsideWriter } from '../main/documents/folderWatchers'
import { noteActive } from '../main/telemetry/activeMonth'
import { trackOnce, usageOrigin, withUsageOrigin } from '../main/telemetry/telemetry'
import {
    APP_METHODS,
    decode,
    encode,
    lineSplitter,
    type AppMethod,
    type AppStatus,
    type RateLimitDetails,
    type RpcErrorKind,
    type RpcRequest,
    type RpcResponse,
} from './protocol'
import { socketPath, tokenFile } from './paths'

export type RpcHooks = {
    status: () => AppStatus
    showWindow: () => void
    /** Called once the reply is sent. */
    quit: () => void
    /** On every authorized request, before it runs. */
    onActivity: () => void
    /** What a CLI run from source should use instead; null where source is expected. */
    officialCli?: () => string | null
    /** The path of the picture `two-weeks easter-egg` shows. */
    easterEgg?: () => string
}

export type RpcServer = {
    close: () => Promise<void>
    /** Requests still running; the idle exit waits for none. */
    inFlight: () => number
    /** Connections not yet past their first authorized request, for CONNECT_GRACE_MS
     *  after they open. Once one has asked, `onActivity` and `inFlight` cover it. */
    connecting: () => number
}

/** Long enough for a CLI to connect and ask, short enough that a client that
 *  never sends a token can't hold a headless app open. */
export const CONNECT_GRACE_MS = 30_000

class RpcFailure extends Error {
    constructor(
        readonly kind: RpcErrorKind,
        message: string,
        readonly extra: RateLimitDetails = {},
    ) {
        super(message)
    }
}

function isRequest(value: unknown): value is RpcRequest {
    if (!value || typeof value !== 'object') return false
    const r = value as Record<string, unknown>
    return (
        typeof r.id === 'number' &&
        typeof r.token === 'string' &&
        typeof r.method === 'string' &&
        Array.isArray(r.params)
    )
}

const isAppMethod = (method: string): method is AppMethod =>
    (APP_METHODS as readonly string[]).includes(method)

/**
 * Listens on the socket under `userData` and writes a fresh token beside it.
 * The caller holds the single instance lock, so anything already at the
 * socket path is a leftover from a crash and is removed.
 */
export async function startRpcServer(userData: string, hooks: RpcHooks): Promise<RpcServer> {
    const token = Buffer.from(randomBytes(32).toString('hex'))
    const tokenPath = tokenFile(userData)
    rmSync(tokenPath, { force: true })
    writeFileSync(tokenPath, token, { mode: 0o600 })

    const path = socketPath(userData)
    if (process.platform !== 'win32') rmSync(path, { force: true })

    let running = 0
    const sockets = new Set<net.Socket>()
    /** When each connection opened, until its first authorized request. */
    const opening = new Map<net.Socket, number>()

    function authorized(given: string) {
        const buffer = Buffer.from(given)
        return buffer.length === token.length && timingSafeEqual(buffer, token)
    }

    async function dispatch(
        socket: net.Socket,
        request: RpcRequest,
    ): Promise<{ result: unknown; after?: () => void }> {
        if (!authorized(request.token)) throw new RpcFailure('auth', 'bad token')
        opening.delete(socket)
        hooks.onActivity()
        try {
            return await answer(request)
        } catch (err) {
            // An older checkout prints a failure's message and drops any field it doesn't know, so this is
            // the only place it sees the note. A newer one says which build it is, and asks for the note itself.
            const notice = request.build ? null : hooks.officialCli?.()
            if (!notice || !(err instanceof RpcFailure)) throw err
            throw new RpcFailure(err.kind, `${err.message}\n\n${notice}`, err.extra)
        }
    }

    async function answer(request: RpcRequest): Promise<{ result: unknown; after?: () => void }> {
        const { method, params } = request
        if (!isAppMethod(method) && !isDataChannel(method) && !isSocketChannel(method))
            throw new RpcFailure('unknownMethod', `unknown method ${method}`)
        const client = request.client === 'mcp' ? 'mcp' : 'cli'
        try {
            return await withUsageOrigin(client, () => run(method, params, request.build))
        } catch (err) {
            const safe = safeError(method, err)
            if (safe instanceof RateLimitedError) {
                const { host, retryAfterMs } = safe
                throw new RpcFailure('rateLimited', safe.message, { host, retryAfterMs })
            }
            throw new RpcFailure(safe instanceof AppError ? 'app' : 'internal', safe.message)
        }
    }

    async function run(
        method: AppMethod | DataChannel | SocketChannel,
        params: unknown[],
        build: RpcRequest['build'],
    ): Promise<{ result: unknown; after?: () => void }> {
        if (method === 'app:status') {
            const officialCli = build === 'shipped' ? null : hooks.officialCli?.()
            return { result: { ...hooks.status(), ...(officialCli ? { officialCli } : {}) } }
        }
        if (method === 'app:easterEgg') return { result: hooks.easterEgg?.() ?? null }
        if (method === 'app:showWindow') {
            hooks.showWindow()
            return { result: null }
        }
        if (method === 'app:quit') return { result: null, after: hooks.quit }

        // Its database writes announce themselves; its folder writes reach the window
        // through the watcher, like another program's.
        checkParams(method, params)
        const handler = (
            isSocketChannel(method) ? socketHandlers[method] : dataHandlers[method]
        ) as (...args: unknown[]) => Promise<unknown>
        const result = await asOutsideWriter(() => handler(...params))
        // After it answers, like every other event: a call that failed isn't counted as use.
        const group = method.slice(0, method.indexOf(':'))
        trackOnce(`cli used|${usageOrigin()}|${group}`, 'cli used', { group })
        void noteActive()
        return { result }
    }

    async function respond(socket: net.Socket, line: string) {
        let id = -1
        let after: (() => void) | undefined
        let response: RpcResponse
        running++
        try {
            const request = decode(line)
            if (!isRequest(request)) throw new RpcFailure('badRequest', 'malformed request')
            id = request.id
            const outcome = await dispatch(socket, request)
            after = outcome.after
            response = { id, result: outcome.result }
        } catch (err) {
            const failure =
                err instanceof RpcFailure ? err : new RpcFailure('badRequest', 'malformed request')
            response = {
                id,
                error: { kind: failure.kind, message: failure.message, ...failure.extra },
            }
        } finally {
            running--
        }
        let reply: string
        try {
            reply = encode(response)
        } catch (err) {
            // A result JSON can't carry (a BigInt, a cycle) would leave the caller waiting.
            console.error('[cli] could not encode a reply:', err)
            reply = encode({ id, error: { kind: 'internal', message: 'reply could not be sent' } })
        }
        if (socket.writable) socket.write(reply, () => after?.())
        else after?.()
    }

    const server = net.createServer((socket) => {
        sockets.add(socket)
        opening.set(socket, Date.now())
        socket.on('close', () => {
            sockets.delete(socket)
            opening.delete(socket)
        })
        socket.on('error', () => socket.destroy())
        const split = lineSplitter((line) => void respond(socket, line))
        socket.on('data', (chunk) => {
            try {
                split(chunk)
            } catch {
                socket.destroy()
            }
        })
    })

    await new Promise<void>((resolve, reject) => {
        server.once('error', reject)
        server.listen(path, () => {
            server.off('error', reject)
            resolve()
        })
    })

    return {
        inFlight: () => running,
        connecting: () =>
            [...opening.values()].filter((at) => Date.now() - at < CONNECT_GRACE_MS).length,
        close: () =>
            new Promise<void>((resolve) => {
                for (const socket of sockets) socket.destroy()
                server.close(() => {
                    rmSync(tokenPath, { force: true })
                    resolve()
                })
            }),
    }
}
