// Reaching the app. The record of why it last stopped is what tells an agent
// that a restart happened, so it must be reported once and never lost to a
// call that couldn't start the app. Nothing here may spawn a real app:
// TWOWEEKS_USER_DATA forbids it.
import { existsSync, rmSync, writeFileSync } from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import net from 'node:net'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CliError, Connection, connect, takeLastExit } from '../../../src/cli/connection'
import { lastExitFile, socketPath, tokenFile, type LastExit } from '../../../src/rpc/paths'
import { startRpcServer } from '../../../src/rpc/server'
import { setupTestDb, testDir } from '../helpers/db'

setupTestDb()

let userData: string
beforeEach(async () => {
    userData = await mkdtemp(path.join(testDir(), 'userData-'))
    vi.stubEnv('TWOWEEKS_USER_DATA', userData)
})
afterEach(() => {
    vi.unstubAllEnvs()
})

const IDLE_EXIT: LastExit = { reason: 'idle', at: '2026-10-22T14:02:00.000Z', idleMinutes: 15 }
const writeLastExit = (record: unknown) =>
    writeFileSync(
        lastExitFile(userData),
        typeof record === 'string' ? record : JSON.stringify(record),
    )

async function failure(run: () => Promise<unknown>): Promise<CliError> {
    try {
        await run()
    } catch (err) {
        if (err instanceof CliError) return err
        throw err
    }
    throw new Error('expected a CliError')
}

const hooks = () => ({
    status: vi.fn(),
    showWindow: vi.fn(),
    quit: vi.fn(),
    onActivity: vi.fn(),
})

describe('the last exit record', () => {
    it('is reported once, then cleared', () => {
        writeLastExit(IDLE_EXIT)
        expect(takeLastExit(userData)).toEqual({
            reason: 'idle',
            stoppedAt: IDLE_EXIT.at,
            idleMinutes: 15,
        })
        expect(existsSync(lastExitFile(userData))).toBe(false)
        expect(takeLastExit(userData)).toEqual({
            reason: 'notRunning',
            stoppedAt: null,
            idleMinutes: null,
        })
    })

    it('reads as not running when unreadable', () => {
        writeLastExit('{broken')
        expect(takeLastExit(userData).reason).toBe('notRunning')
    })

    it('survives a call that could not start the app', async () => {
        writeLastExit(IDLE_EXIT)
        const err = await failure(() => connect('dev', true))
        expect(err.exitCode).toBe(3)
        expect(err.kind).toBe('unreachable')
        expect(existsSync(lastExitFile(userData))).toBe(true)
    })
})

describe('connecting', () => {
    it('resolves null without starting anything when asked not to start', async () => {
        expect(await connect('dev', false)).toBeNull()
    })

    it('closes the socket when the token is missing', async () => {
        const server = await startRpcServer(userData, hooks())
        rmSync(tokenFile(userData))
        const err = await failure(() => connect('dev', false))
        expect(err.exitCode).toBe(3)
        await vi.waitFor(() => expect(server.connecting()).toBe(0))
        await server.close()
    })

    it('reports no start when the app was already running', async () => {
        const server = await startRpcServer(userData, hooks())
        const connected = await connect('dev', true)
        expect(connected.started).toBeNull()
        expect(await connected.connection.call('company:getAll')).toEqual([])
        connected.connection.close()
        await server.close()
    })

    it('leaves off a trailing undefined param, which JSON would send as null', async () => {
        const server = await startRpcServer(userData, hooks())
        const { connection } = await connect('dev', true)
        // 'force' is optional but not nullable, so a null would fail the param check.
        vi.spyOn(console, 'error').mockImplementation(() => undefined)
        // No resume folder here, so the handler fails, but past the param check.
        const err = await failure(() => connection.call('documents:render', 'a', null, undefined))
        expect(err.message).not.toContain('force')
        connection.close()
        await server.close()
    })
})

describe('errors from the app', () => {
    it("are a failed command when they are the handler's", async () => {
        const server = await startRpcServer(userData, hooks())
        const { connection } = await connect('dev', true)
        const err = await failure(() =>
            connection.call('applicationTracker:setFavorite', 'missing', true),
        )
        expect(err.exitCode).toBe(1)
        expect(err.kind).toBe('app')
        connection.close()
        await server.close()
    })

    it('are unreachable when the token is refused', async () => {
        const server = await startRpcServer(userData, hooks())
        const socket = net.createConnection(socketPath(userData))
        await new Promise((resolve) => socket.once('connect', resolve))
        const connection = new Connection(socket, 'wrong')
        const err = await failure(() => connection.call('company:getAll'))
        expect(err.exitCode).toBe(3)
        connection.close()
        await server.close()
    })

    it('fail a pending call when the app closes the connection', async () => {
        const server = await startRpcServer(userData, {
            ...hooks(),
            onActivity: vi.fn(() => void server.close()),
        })
        const { connection } = await connect('dev', true)
        const err = await failure(() => connection.call('company:getAll'))
        expect(err.message).toBe('two weeks closed the connection')
    })

    it('fail a call made after the app closed the connection', async () => {
        const server = await startRpcServer(userData, hooks())
        const { connection } = await connect('dev', true)
        await server.close()
        await failure(() => connection.call('company:getAll'))
        const err = await failure(() => connection.call('company:getAll'))
        expect(err.message).toBe('two weeks closed the connection')
    })
})
