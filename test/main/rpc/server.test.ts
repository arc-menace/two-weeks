// The CLI socket against a real migrated database. Guards what the CLI relies
// on: only a caller holding the token gets in, only data channels are served,
// errors leave the process as safely as they leave over IPC, and a write says
// what it changed so the window can re-read it.
import { once } from 'node:events'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import net from 'node:net'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { socketPath, tokenFile } from '../../../src/rpc/paths'
import {
    decode,
    encode,
    lineSplitter,
    type AppStatus,
    type RpcResponse,
} from '../../../src/rpc/protocol'
import {
    CONNECT_GRACE_MS,
    startRpcServer,
    type RpcHooks,
    type RpcServer,
} from '../../../src/rpc/server'
import { getDb } from '../../../src/db'
import { onDataChanges } from '../../../src/db/changes'
import type { DataChanges } from '../../../src/shared/dataChanges'
import { setupTestDb, testDir } from '../helpers/db'
import { makeCompany } from '../helpers/factories'
import { recordUsage } from '../helpers/usage'
import { initActiveMonth } from '../../../src/main/telemetry/activeMonth'

setupTestDb()

const STATUS: AppStatus = {
    pid: 1,
    packaged: false,
    headless: true,
    launchedByCli: true,
    startedAt: new Date('2026-10-22T14:00:00.000Z'),
    idleMinutes: 15,
    dbFile: 'test.db',
}

let userData: string
let server: RpcServer | null
type Hooks = Required<RpcHooks>
let hooks: { [K in keyof Hooks]: Mock<Hooks[K]> }
const sockets: net.Socket[] = []

beforeEach(async () => {
    userData = await mkdtemp(path.join(testDir(), 'userData-'))
    hooks = {
        status: vi.fn<RpcHooks['status']>(() => STATUS),
        showWindow: vi.fn<RpcHooks['showWindow']>(),
        quit: vi.fn<RpcHooks['quit']>(),
        onActivity: vi.fn<RpcHooks['onActivity']>(),
        officialCli: vi.fn<Hooks['officialCli']>(() => null),
        easterEgg: vi.fn<Hooks['easterEgg']>(() => '/app/easter-egg.png'),
    }
    server = await startRpcServer(userData, hooks)
})

afterEach(async () => {
    for (const socket of sockets.splice(0)) socket.destroy()
    await server?.close()
    server = null
})

const token = () => readFileSync(tokenFile(userData), 'utf8')

/** A client that sends raw lines and reads replies in order. */
async function client() {
    const socket = net.createConnection(socketPath(userData))
    sockets.push(socket)
    await once(socket, 'connect')
    const replies: RpcResponse[] = []
    const waiting: ((reply: RpcResponse) => void)[] = []
    socket.on(
        'data',
        lineSplitter((line) => {
            const reply = decode(line) as RpcResponse
            const next = waiting.shift()
            if (next) next(reply)
            else replies.push(reply)
        }),
    )
    return {
        socket,
        send: (line: string) => {
            socket.write(line.endsWith('\n') ? line : line + '\n')
            return new Promise<RpcResponse>((resolve) => {
                const ready = replies.shift()
                if (ready) resolve(ready)
                else waiting.push(resolve)
            })
        },
    }
}

async function call(method: string, params: unknown[] = [], withToken = token(), extra = {}) {
    const { send } = await client()
    return send(encode({ id: 7, token: withToken, method, params, ...extra }))
}

const errorOf = (reply: RpcResponse) => ('error' in reply ? reply.error : null)
const resultOf = (reply: RpcResponse) => {
    if ('error' in reply) throw new Error(`expected a result, got ${reply.error.message}`)
    return reply.result
}

describe('access', () => {
    it('refuses a wrong token without running the call', async () => {
        const reply = await call('company:create', [{ name: 'Initech' }], 'x'.repeat(64))
        expect(errorOf(reply)).toEqual({ kind: 'auth', message: 'bad token' })
        expect(resultOf(await call('company:getAll'))).toEqual([])
    })

    it('refuses a token of a different length', async () => {
        expect(errorOf(await call('company:getAll', [], 'short'))?.kind).toBe('auth')
    })

    it('writes a fresh token at each start, readable only by the user', async () => {
        const first = token()
        await server!.close()
        server = await startRpcServer(userData, hooks)
        expect(token()).not.toBe(first)
        if (process.platform !== 'win32') {
            expect(statSync(tokenFile(userData)).mode & 0o777).toBe(0o600)
        }
    })

    it('removes the token on close', async () => {
        await server!.close()
        server = null
        expect(existsSync(tokenFile(userData))).toBe(false)
    })

    it.runIf(process.platform !== 'win32')(
        'replaces a socket file a crashed app left behind',
        async () => {
            await server!.close()
            writeFileSync(socketPath(userData), 'stale')
            server = await startRpcServer(userData, hooks)
            expect(resultOf(await call('company:getAll'))).toEqual([])
        },
    )
})

describe('methods', () => {
    it('serves data channels through the handlers', async () => {
        await makeCompany({ name: 'Initech' })
        const companies = resultOf(await call('company:getAll')) as { name: string }[]
        expect(companies.map((c) => c.name)).toEqual(['Initech'])
    })

    it('refuses window-only channels', async () => {
        for (const method of ['company:pickLogo', 'ai:startInterview', 'window:isFullScreen']) {
            expect(errorOf(await call(method, ['x']))).toEqual({
                kind: 'unknownMethod',
                message: `unknown method ${method}`,
            })
        }
    })

    it('refuses a name that is no channel at all', async () => {
        expect(errorOf(await call('toString'))?.kind).toBe('unknownMethod')
    })

    it('answers app:status from main, dates intact', async () => {
        const status = resultOf(await call('app:status')) as AppStatus
        expect(status).toEqual(STATUS)
        expect(status.startedAt).toBeInstanceOf(Date)
    })

    it('opens the window through main', async () => {
        resultOf(await call('app:showWindow'))
        expect(hooks.showWindow).toHaveBeenCalledOnce()
    })

    it('gives the easter egg picture path', async () => {
        expect(resultOf(await call('app:easterEgg'))).toBe('/app/easter-egg.png')
    })

    it('replies to app:quit before the app goes', async () => {
        hooks.quit.mockImplementation(() => void server?.close())
        expect(resultOf(await call('app:quit'))).toBeNull()
        await vi.waitFor(() => expect(hooks.quit).toHaveBeenCalledOnce())
    })
})

describe('malformed requests', () => {
    it('answers a line that is not JSON', async () => {
        const { send } = await client()
        expect(errorOf(await send('{nope'))).toEqual({
            kind: 'badRequest',
            message: 'malformed request',
        })
    })

    it('answers a request missing its params', async () => {
        const { send } = await client()
        const reply = await send(encode({ id: 3, token: token(), method: 'company:getAll' }))
        expect(errorOf(reply)?.kind).toBe('badRequest')
    })

    it('keeps the connection open for the next request', async () => {
        const { send } = await client()
        await send('{nope')
        const reply = await send(
            encode({ id: 4, token: token(), method: 'company:getAll', params: [] }),
        )
        expect(reply).toEqual({ id: 4, result: [] })
    })
})

describe('errors', () => {
    it("pass a handler's own message through", async () => {
        const reply = await call('company:update', [
            {
                id: 'missing',
                name: 'X',
                url: null,
                description: null,
                phone: null,
                reviewsUrl: null,
                reviewsRating: null,
            },
        ])
        expect(errorOf(reply)?.kind).toBe('app')
        expect(errorOf(reply)?.message).toContain('not found')
    })

    it('report a failing app method by name, not as a malformed request', async () => {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
        hooks.showWindow.mockImplementation(() => {
            throw new Error('no preload')
        })
        const reply = await call('app:showWindow')
        expect(errorOf(reply)).toEqual({ kind: 'internal', message: 'app:showWindow failed' })
        logged.mockRestore()
    })

    it('replace anything else with the channel name', async () => {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
        const select = vi.spyOn(getDb(), 'select').mockImplementation(() => {
            throw new Error('SQLITE_ERROR: no such table: company')
        })
        const reply = await call('company:getAll')
        expect(errorOf(reply)).toEqual({ kind: 'internal', message: 'company:getAll failed' })
        expect(logged).toHaveBeenCalled()
        select.mockRestore()
        logged.mockRestore()
    })

    it('refuses params that do not fit the channel, naming the first that is wrong', async () => {
        const reply = await call('company:create', [
            {
                name: 3,
                url: null,
                description: null,
                phone: null,
                reviewsUrl: null,
                reviewsRating: null,
            },
        ])
        expect(errorOf(reply)).toEqual({
            kind: 'app',
            message: 'company:create: input.name must be text, not number',
        })
        expect(resultOf(await call('company:getAll'))).toEqual([])
    })

    it('refuses a missing param the channel requires', async () => {
        expect(errorOf(await call('company:get'))).toEqual({
            kind: 'app',
            message: 'company:get: id must be text, not undefined',
        })
    })
})

describe('what changed', () => {
    // The database announces every write itself (db/changes.ts), the CLI's included.
    function listen() {
        const announced: DataChanges[] = []
        unsubscribe = onDataChanges((changes) => announced.push(changes))
        return announced
    }
    let unsubscribe: (() => void) | null = null
    afterEach(() => unsubscribe?.())

    it('announces the rows a write touched', async () => {
        const announced = listen()
        const id = resultOf(
            await call('company:create', [
                {
                    name: 'Initech',
                    url: null,
                    description: null,
                    phone: null,
                    reviewsUrl: null,
                    reviewsRating: null,
                },
            ]),
        )
        expect(announced).toEqual([{ company: [id] }])
    })

    it('announces nothing for a read', async () => {
        const announced = listen()
        await call('company:getAll')
        await call('applicationTracker:getAll')
        expect(announced).toEqual([])
    })

    it('announces nothing for a write that failed', async () => {
        const announced = listen()
        await call('company:update', [
            {
                id: 'missing',
                name: 'X',
                url: null,
                description: null,
                phone: null,
                reviewsUrl: null,
                reviewsRating: null,
            },
        ])
        expect(announced).toEqual([])
    })
})

describe('activity', () => {
    it('counts a request as running from before its handler until it replies', async () => {
        let during = -1
        hooks.onActivity.mockImplementation(() => (during = server!.inFlight()))
        await call('company:getAll')
        expect(during).toBe(1)
        expect(server!.inFlight()).toBe(0)
    })

    it('counts a connection from before its first request until it closes', async () => {
        const { socket } = await client()
        await vi.waitFor(() => expect(server!.connecting()).toBe(1))
        socket.destroy()
        await vi.waitFor(() => expect(server!.connecting()).toBe(0))
    })

    it('stops counting a connection once it has made an authorized request', async () => {
        const { send } = await client()
        await vi.waitFor(() => expect(server!.connecting()).toBe(1))
        await send(encode({ id: 1, token: token(), method: 'company:getAll', params: [] }))
        expect(server!.connecting()).toBe(0)
    })

    it('stops counting a connection that never authorizes after the grace', async () => {
        const { send } = await client()
        await send(encode({ id: 1, token: 'wrong', method: 'company:getAll', params: [] }))
        expect(server!.connecting()).toBe(1)
        vi.useFakeTimers({ toFake: ['Date'] })
        try {
            vi.setSystemTime(Date.now() + CONNECT_GRACE_MS)
            expect(server!.connecting()).toBe(0)
        } finally {
            vi.useRealTimers()
        }
    })

    it('marks activity only for a caller with the token', async () => {
        await call('company:getAll')
        await call('company:getAll', [], 'wrong')
        expect(hooks.onActivity).toHaveBeenCalledOnce()
    })
})

describe('usage', () => {
    it("sends 'cli used' once a launch per channel group and client, only for a call that worked", async () => {
        const usage = recordUsage()
        const { send } = await client()
        const ask = (method: string, extra: object = {}) =>
            send(encode({ id: 1, token: token(), method, params: [], ...extra }))
        await ask('company:getAll')
        await ask('company:getAll')
        await ask('company:getAll', { client: 'mcp' })
        await ask('app:status')
        await ask('applicationTracker:setFavorite', { params: ['no-such-id', true] })
        expect(usage.named('cli used')).toEqual([
            { group: 'company', origin: 'cli' },
            { group: 'company', origin: 'mcp' },
        ])
    })

    it('counts a call that worked as use this month, but not a status check or a failed call', async () => {
        const usage = recordUsage()
        initActiveMonth(path.join(userData, 'active-month.json'))
        await call('app:status')
        await call('applicationTracker:setFavorite', ['no-such-id', true])
        expect(usage.named('active-this-month')).toEqual([])
        await call('company:getAll')
        expect(usage.named('active-this-month')).toEqual([{ origin: 'cli' }])
    })
})

describe('the note for a CLI run from source', () => {
    const NOTE = 'Use the installed two-weeks.'
    const REFUSED = ['company:create', [{ name: '' }]] as const
    const refusal = async (extra = {}) =>
        errorOf(await call(REFUSED[0], [...REFUSED[1]], token(), extra))!

    it('ends the errors an unmarked request gets, the one place an old checkout shows it', async () => {
        const plain = await refusal()
        hooks.officialCli.mockReturnValue(NOTE)
        const noted = await refusal()
        expect(noted).toEqual({ ...plain, message: `${plain.message}\n\n${NOTE}` })
        expect(errorOf(await call('no:such'))!.message).toBe(`unknown method no:such\n\n${NOTE}`)
    })

    it('leaves the errors of a client that says its build alone', async () => {
        const plain = await refusal()
        hooks.officialCli.mockReturnValue(NOTE)
        expect(await refusal({ build: 'shipped' })).toEqual(plain)
        expect(await refusal({ build: 'source' })).toEqual(plain)
    })

    it('never changes a result, except as a field of status', async () => {
        await makeCompany({ name: 'Initech' })
        const before = resultOf(await call('company:getAll'))
        hooks.officialCli.mockReturnValue(NOTE)
        expect(resultOf(await call('company:getAll'))).toEqual(before)
        expect(resultOf(await call('app:status'))).toEqual({ ...STATUS, officialCli: NOTE })
        const shipped = await call('app:status', [], token(), { build: 'shipped' })
        expect(resultOf(shipped)).toEqual(STATUS)
    })

    it('tells a caller without the token nothing', async () => {
        hooks.officialCli.mockReturnValue(NOTE)
        expect(errorOf(await call('app:status', [], 'x'.repeat(64)))!.message).toBe('bad token')
    })
})
