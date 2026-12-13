import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    GetLogs,
    LOG_BUFFER_SIZE,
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

const readLines = (file: string) => readFileSync(file, 'utf8').split('\n').filter(Boolean)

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
        writeFileSync(file, 'last run\n')
        initLogFile(file)
        expect(readFileSync(path.join(dir, 'main.previous.log'), 'utf8')).toBe('last run\n')
        expect(existsSync(file)).toBe(false)
        addLogEntry('info', 'main', 'this run')
        expect(readLines(file)).toEqual([expect.stringContaining('this run')])
    })

    it('replaces an older main.previous.log with the newer run', () => {
        const file = path.join(dir, 'main.log')
        writeFileSync(path.join(dir, 'main.previous.log'), 'two runs ago\n')
        writeFileSync(file, 'last run\n')
        initLogFile(file)
        expect(readFileSync(path.join(dir, 'main.previous.log'), 'utf8')).toBe('last run\n')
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
        captureConsole(target as unknown as Console)
        target.log('l')
        target.info('i')
        target.debug('d')
        target.warn('w')
        target.error('e')
        const { entries } = await GetLogs()
        expect(entries.map(({ level, source, message }) => [level, source, message])).toEqual([
            ['info', 'main', 'l'],
            ['info', 'main', 'i'],
            ['debug', 'main', 'd'],
            ['warn', 'main', 'w'],
            ['error', 'main', 'e'],
        ])
    })

    it('formats the arguments as node does', async () => {
        const target = fakeConsole()
        captureConsole(target as unknown as Console)
        target.log('%d items', 3)
        target.log('state', { open: true })
        expect((await GetLogs()).entries.map((entry) => entry.message)).toEqual([
            '3 items',
            'state { open: true }',
        ])
    })

    it('still calls the original method with the original arguments', () => {
        const target = fakeConsole()
        const original = target.warn
        captureConsole(target as unknown as Console)
        const detail = { code: 1 }
        target.warn('careful', detail)
        expect(original).toHaveBeenCalledWith('careful', detail)
    })
})
