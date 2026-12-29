import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    GetLogs,
    LOG_BUFFER_SIZE,
    LOG_HEADER,
    MAX_ENTRY_LENGTH,
    MAX_LOG_BYTES,
    OpenLogFolder,
    addLogEntry,
    captureConsole,
    initLogFile,
    onLogEntry,
    resetLogStore,
} from '../../../src/main/logging/logStore'
import { formatLogLine } from '../../../src/shared/logs'

let dir: string

beforeEach(() => {
    resetLogStore()
    dir = mkdtempSync(path.join(tmpdir(), 'two-weeks-logs-'))
})

afterEach(() => {
    resetLogStore()
    vi.restoreAllMocks()
    rmSync(dir, { recursive: true, force: true })
})

/** Without the header. */
const readLines = (file: string) =>
    readFileSync(file, 'utf8').replace(LOG_HEADER, '').split('\n').filter(Boolean)
const LAST_RUN = `${LOG_HEADER}last run\n`

describe('the log file', () => {
    it('creates its missing folder and receives each entry', () => {
        const file = path.join(dir, 'nested', 'logs', 'main.log')
        initLogFile(file)
        addLogEntry('info', 'main', 'hello')
        expect(readLines(file)).toHaveLength(1)
        expect(readLines(file)[0]).toContain('hello')
    })

    it("moves the last run's file to main.previous.log and starts empty", () => {
        const file = path.join(dir, 'main.log')
        writeFileSync(file, LAST_RUN)
        initLogFile(file)
        expect(readFileSync(path.join(dir, 'main.previous.log'), 'utf8')).toBe(LAST_RUN)
        expect(readLines(file)).toEqual([])
        addLogEntry('info', 'main', 'this run')
        expect(readLines(file)).toEqual([expect.stringContaining('this run')])
    })

    it('replaces an older main.previous.log with the newer run', () => {
        const file = path.join(dir, 'main.log')
        writeFileSync(path.join(dir, 'main.previous.log'), `${LOG_HEADER}two runs ago\n`)
        writeFileSync(file, LAST_RUN)
        initLogFile(file)
        expect(readFileSync(path.join(dir, 'main.previous.log'), 'utf8')).toBe(LAST_RUN)
    })

    // Versions before sc-139 logged raw error text.
    it('deletes logs an older version wrote, which can hold user data', () => {
        const file = path.join(dir, 'main.log')
        const previous = path.join(dir, 'main.previous.log')
        writeFileSync(file, 'saving Acme Robotics failed\n')
        writeFileSync(previous, '')
        initLogFile(file)
        expect(readFileSync(file, 'utf8')).toBe(LOG_HEADER)
        expect(existsSync(previous)).toBe(false)
    })

    it('starts a new file at the size cap, keeping one before it', () => {
        const file = path.join(dir, 'main.log')
        const previous = path.join(dir, 'main.previous.log')
        initLogFile(file)
        const fill = 'é'.repeat(MAX_ENTRY_LENGTH)
        for (let i = 0; i < 400; i++) addLogEntry('info', 'main', `${i} ${fill}`)
        expect(statSync(file).size).toBeLessThanOrEqual(MAX_LOG_BYTES)
        expect(statSync(previous).size).toBeLessThanOrEqual(MAX_LOG_BYTES)
        // Rotated files start with the header too, so the next launch keeps them.
        for (const log of [file, previous])
            expect(readFileSync(log, 'utf8').startsWith(LOG_HEADER)).toBe(true)
        expect(readLines(file).at(-1)).toContain(' 399 é')
        const firstKept = Number(/\] (\d+) é/.exec(readLines(file)[0]!)![1])
        expect(readLines(previous).at(-1)).toContain(` ${firstKept - 1} é`)
    })

    it("stays under the cap when the full file can't be moved", () => {
        const file = path.join(dir, 'main.log')
        initLogFile(file)
        mkdirSync(path.join(dir, 'main.previous.log', 'in the way'), { recursive: true })
        const fill = 'x'.repeat(MAX_ENTRY_LENGTH)
        for (let i = 0; i < 300; i++) addLogEntry('info', 'main', `${i} ${fill}`)
        expect(statSync(file).size).toBeLessThanOrEqual(MAX_LOG_BYTES)
        expect(readLines(file).at(-1)).toContain(' 299 x')
    })

    it('cuts a very long entry', async () => {
        addLogEntry('info', 'main', 'x'.repeat(MAX_ENTRY_LENGTH * 2))
        expect((await GetLogs()).entries[0]!.message).toHaveLength(MAX_ENTRY_LENGTH + 1)
    })

    it('reports a folder it cannot create instead of throwing, and keeps buffering', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {})
        writeFileSync(path.join(dir, 'blocker'), '')
        expect(() => initLogFile(path.join(dir, 'blocker', 'main.log'))).not.toThrow()
        expect(error).toHaveBeenCalledOnce()
        addLogEntry('warn', 'main', 'still kept')
        const snapshot = await GetLogs()
        expect(snapshot.file).toBeNull()
        expect(snapshot.entries.map((entry) => entry.message)).toEqual(['still kept'])
    })

    it('writes one formatLogLine line per entry', async () => {
        const file = path.join(dir, 'main.log')
        initLogFile(file)
        addLogEntry('info', 'main', 'first')
        addLogEntry('error', 'renderer', 'second')
        const { entries } = await GetLogs()
        expect(readLines(file)).toEqual(entries.map(formatLogLine))
    })

    it('survives the file being deleted mid-run', async () => {
        const file = path.join(dir, 'main.log')
        initLogFile(file)
        addLogEntry('info', 'main', 'before')
        rmSync(file)
        expect(() => addLogEntry('info', 'main', 'after')).not.toThrow()
        expect((await GetLogs()).entries.at(-1)?.message).toBe('after')
        // Still kept by the next launch.
        initLogFile(file)
        expect(readLines(path.join(dir, 'main.previous.log'))).toEqual([
            expect.stringContaining('after'),
        ])
    })

    it("adds to the last run's file when it can't be moved at launch, still under the cap", () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        const file = path.join(dir, 'main.log')
        writeFileSync(file, LAST_RUN)
        mkdirSync(path.join(dir, 'main.previous.log', 'in the way'), { recursive: true })
        initLogFile(file)
        addLogEntry('info', 'main', 'this run')
        expect(readLines(file)).toEqual(['last run', expect.stringContaining('this run')])
        const fill = 'x'.repeat(MAX_ENTRY_LENGTH)
        for (let i = 0; i < 300; i++) addLogEntry('info', 'main', `${i} ${fill}`)
        expect(statSync(file).size).toBeLessThanOrEqual(MAX_LOG_BYTES)
    })
})

// covers SET-114
describe('OpenLogFolder', () => {
    it('opens the folder the log is in', async () => {
        const open = vi.fn(() => Promise.resolve(''))
        initLogFile(path.join(dir, 'logs', 'main.log'))
        await OpenLogFolder(open)
        expect(open).toHaveBeenCalledExactlyOnceWith(path.join(dir, 'logs'))
    })

    it('refuses when the OS reports an error, or nothing is being written', async () => {
        const open = vi.fn(() => Promise.resolve('No application'))
        await expect(OpenLogFolder(open)).rejects.toMatchObject({
            key: 'errors.app.logs.openFailed',
        })
        expect(open).not.toHaveBeenCalled()
        initLogFile(path.join(dir, 'main.log'))
        await expect(OpenLogFolder(open)).rejects.toMatchObject({
            key: 'errors.app.logs.openFailed',
        })
    })
})

describe('the buffer', () => {
    it('numbers entries from 1, one apart', async () => {
        addLogEntry('info', 'main', 'a')
        addLogEntry('info', 'main', 'b')
        addLogEntry('info', 'main', 'c')
        expect((await GetLogs()).entries.map((entry) => entry.id)).toEqual([1, 2, 3])
    })

    it('keeps only the newest entries past the cap, ids still counting', async () => {
        for (let i = 1; i <= LOG_BUFFER_SIZE + 5; i++) addLogEntry('info', 'main', `line ${i}`)
        const { entries } = await GetLogs()
        expect(entries).toHaveLength(LOG_BUFFER_SIZE)
        expect(entries[0]!.id).toBe(6)
        expect(entries.at(-1)!.id).toBe(LOG_BUFFER_SIZE + 5)
    })

    it('tells listeners about each entry until they unsubscribe', () => {
        const listener = vi.fn()
        const unsubscribe = onLogEntry(listener)
        addLogEntry('info', 'main', 'seen')
        unsubscribe()
        addLogEntry('info', 'main', 'unseen')
        expect(listener).toHaveBeenCalledOnce()
        expect(listener).toHaveBeenCalledWith(expect.objectContaining({ message: 'seen' }))
    })

    it('hands out a copy', async () => {
        addLogEntry('info', 'main', 'kept')
        const first = await GetLogs()
        first.entries.length = 0
        expect((await GetLogs()).entries).toHaveLength(1)
    })

    it('reports the file it writes to', async () => {
        const file = path.join(dir, 'main.log')
        initLogFile(file)
        expect((await GetLogs()).file).toBe(file)
    })
})

describe('captureConsole', () => {
    function fakeConsole() {
        return {
            log: vi.fn(),
            info: vi.fn(),
            debug: vi.fn(),
            warn: vi.fn(),
            error: vi.fn(),
        }
    }

    it('maps each method to its level, from main', async () => {
        const target = fakeConsole()
        captureConsole(target as unknown as Console, { rawOutput: true })
        target.log('[t] l')
        target.info('[t] i')
        target.debug('[t] d')
        target.warn('[t] w')
        target.error('[t] e')
        const { entries } = await GetLogs()
        expect(entries.map(({ level, source, message }) => [level, source, message])).toEqual([
            ['info', 'main', '[t] l'],
            ['info', 'main', '[t] i'],
            ['debug', 'main', '[t] d'],
            ['warn', 'main', '[t] w'],
            ['error', 'main', '[t] e'],
        ])
    })

    it('gives a dev terminal the original arguments, and the log only what is safe', async () => {
        const target = fakeConsole()
        const original = target.warn
        captureConsole(target as unknown as Console, { rawOutput: true })
        target.warn('[t] careful:', 'Acme Robotics')
        expect(original).toHaveBeenCalledWith('[t] careful:', 'Acme Robotics')
        expect((await GetLogs()).entries[0]!.message).toBe('[t] careful: (text withheld)')
    })

    it('gives any other output what the log keeps', () => {
        const target = fakeConsole()
        const original = target.warn
        captureConsole(target as unknown as Console, { rawOutput: false })
        target.warn('[t] careful:', 'Acme Robotics')
        expect(original).toHaveBeenCalledExactlyOnceWith('[t] careful: (text withheld)')
    })
})
