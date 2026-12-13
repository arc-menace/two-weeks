// The bundled tools' --version check, run against a fake tool
// (fixtures/fakeTool.mjs). Guards the version parsing, the messages Settings
// shows for each kind of failure, and that every ask checks again.
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    checkTool,
    GetRenderToolsStatus,
    initRenderTools,
    renderToolPath,
} from '../../../src/main/render/tools'

type Callback = (err: Error | null, stdout: string, stderr: string) => void

// Calls through to the real execFile unless a test fakes the result.
const spawns = vi.hoisted(() => ({
    files: [] as string[],
    fake: null as null | ((callback: Callback) => void),
}))

vi.mock('node:child_process', async (importOriginal) => {
    const actual = await importOriginal<typeof import('node:child_process')>()
    const execFile = (file: string, args: string[], options: object, callback: Callback) => {
        spawns.files.push(file)
        if (spawns.fake) return spawns.fake(callback)
        return actual.execFile(file, args, options, callback)
    }
    return { ...actual, execFile, default: { ...actual, execFile } }
})

const FIXTURE = fileURLToPath(new URL('./fixtures/fakeTool.mjs', import.meta.url))

type Scenario = { stdout?: string; stderr?: string; exit?: number }
const runFake = (scenario: Scenario) =>
    checkTool(process.execPath, [FIXTURE, JSON.stringify(scenario)])

let dir: string

beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'two-weeks-tools-'))
    spawns.files = []
    spawns.fake = null
})

afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
})

describe('checkTool', () => {
    it("reads pandoc's version from its first line", async () => {
        const status = await runFake({ stdout: 'pandoc 3.12.1\nFeatures: +server +lua\n' })
        expect(status).toEqual({ ok: true, version: '3.12.1' })
    })

    it("reads typst's version without the commit hash", async () => {
        const status = await runFake({ stdout: 'typst 0.15.1 (9dfd3a08)\n' })
        expect(status).toEqual({ ok: true, version: '0.15.1' })
    })

    it('reports a missing binary with its path', async () => {
        const missing = path.join(dir, 'pandoc.exe')
        expect(await checkTool(missing)).toEqual({ ok: false, error: `Not found at ${missing}` })
    })

    it('reports a failing exit with its code and stderr', async () => {
        const status = await runFake({ stderr: 'bad install\n', exit: 3 })
        expect(status).toEqual({ ok: false, error: 'Exited with code 3: bad install' })
    })

    it('reports a tool stopped by a signal without repeating its stderr', async () => {
        const killed = Object.assign(new Error('Command failed: typst --version\nkilled\n'), {
            code: null,
            signal: 'SIGKILL',
            killed: false,
        })
        spawns.fake = (callback) => callback(killed, '', 'killed\n')
        expect(await checkTool(path.join(dir, 'typst'))).toEqual({
            ok: false,
            error: 'Stopped by SIGKILL: killed',
        })
    })

    it('reports output it cannot read a version from', async () => {
        expect(await runFake({ stdout: '' })).toEqual({
            ok: false,
            error: 'Unexpected --version output: ',
        })
        expect(await runFake({ stdout: 'pandoc\n' })).toEqual({
            ok: false,
            error: 'Unexpected --version output: pandoc',
        })
    })
})

describe('GetRenderToolsStatus', () => {
    it('reports both tools missing from an empty folder', async () => {
        initRenderTools(dir)
        expect(await GetRenderToolsStatus()).toEqual({
            pandoc: { ok: false, error: `Not found at ${renderToolPath('pandoc')}` },
            typst: { ok: false, error: `Not found at ${renderToolPath('typst')}` },
        })
        expect(path.dirname(renderToolPath('typst'))).toBe(dir)
    })

    it('shares a check that is still running', async () => {
        spawns.fake = (callback) => callback(null, 'tool 1.0.0\n', '')
        initRenderTools(dir)
        const [first, second] = await Promise.all([GetRenderToolsStatus(), GetRenderToolsStatus()])
        expect(second).toBe(first)
        expect(first.pandoc).toEqual({ ok: true, version: '1.0.0' })
        expect(spawns.files).toEqual([renderToolPath('pandoc'), renderToolPath('typst')])
    })

    it('checks again after a failure', async () => {
        initRenderTools(dir)
        expect((await GetRenderToolsStatus()).pandoc.ok).toBe(false)
        spawns.fake = (callback) => callback(null, 'tool 1.0.0\n', '')
        expect((await GetRenderToolsStatus()).pandoc).toEqual({ ok: true, version: '1.0.0' })
        expect(spawns.files).toHaveLength(4)
    })

    it('checks again after a success, so a removed tool shows', async () => {
        spawns.fake = (callback) => callback(null, 'tool 1.0.0\n', '')
        initRenderTools(dir)
        expect((await GetRenderToolsStatus()).pandoc.ok).toBe(true)
        spawns.fake = null
        expect((await GetRenderToolsStatus()).pandoc).toEqual({
            ok: false,
            error: `Not found at ${renderToolPath('pandoc')}`,
        })
    })

    it('checks again after a check that threw', async () => {
        vi.resetModules()
        const fresh = await import('../../../src/main/render/tools')
        await expect(fresh.GetRenderToolsStatus()).rejects.toThrow(
            'initRenderTools() has not been called',
        )
        fresh.initRenderTools(dir)
        expect((await fresh.GetRenderToolsStatus()).pandoc.ok).toBe(false)
    })
})
