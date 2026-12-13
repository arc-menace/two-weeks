// "Report a bug" (sc-86): what main hands the dialog and what the zip holds. No job-search text leaves.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
    BUG_REPORT_FILE_NAME,
    GetBugReportDetails,
    MAX_ZIP_LOG_LINES,
    RECENT_LOG_LINES,
    SaveBugReport,
    bugReportFiles,
    initBugReport,
} from '../../src/main/bugReport'
import { AppError } from '../../src/main/handlers/shared'
import { addLogEntry, initLogFile, resetLogStore } from '../../src/main/logging/logStore'

const PRIVATE = [
    'Acme Robotics',
    'jane@example.com',
    'https://jobs.acme.com/123',
    'C:\\Users\\jane\\Acme offer',
]
const LEAKY = `saving "Acme Robotics" for jane@example.com from https://jobs.acme.com/123 at C:\\Users\\jane\\Acme offer`

let dir: string
let logFile: string

beforeEach(async () => {
    resetLogStore()
    dir = await mkdtemp(path.join(tmpdir(), 'two-weeks-bug-report-'))
    logFile = path.join(dir, 'logs', 'main.log')
    initBugReport({
        version: '1.2.3',
        packaged: true,
        systemVersion: '10.0.26300',
        downloadsFolder: path.join(dir, 'downloads'),
    })
})

afterEach(async () => {
    resetLogStore()
    await rm(dir, { recursive: true, force: true })
})

const expectNothingPrivate = (text: string) => {
    for (const item of PRIVATE) expect(text).not.toContain(item)
}

describe('the details the dialog gets', () => {
    it('names the app version, build and OS version', async () => {
        const { diagnostics } = await GetBugReportDetails()
        expect(diagnostics).toContain('App version: 1.2.3 (packaged)')
        expect(diagnostics).toContain('10.0.26300')
        expect(diagnostics).toContain(`Node: ${process.versions.node}`)
    })

    it('carries only the last lines of the log', async () => {
        for (let i = 0; i < RECENT_LOG_LINES + 5; i++) addLogEntry('info', 'main', `line ${i}`)
        const lines = (await GetBugReportDetails()).recentLog.split('\n')
        expect(lines).toHaveLength(RECENT_LOG_LINES)
        expect(lines.at(-1)).toContain(`line ${RECENT_LOG_LINES + 4}`)
    })

    it('scrubs every line, a multi-line message included', async () => {
        addLogEntry('error', 'main', `first\n${LEAKY}`)
        const { recentLog } = await GetBugReportDetails()
        expectNothingPrivate(recentLog)
        expect(recentLog).toContain('<quoted>')
        expect(recentLog).toContain('<email>')
    })

    it('is empty of log lines before anything is logged', async () => {
        expect((await GetBugReportDetails()).recentLog).toBe('')
    })
})

describe('the zip', () => {
    it("holds the diagnostics and both launches' logs, scrubbed", async () => {
        initLogFile(logFile)
        addLogEntry('info', 'main', `last launch ${LEAKY}`)
        resetLogStore()
        initLogFile(logFile)
        addLogEntry('info', 'main', `this launch ${LEAKY}`)

        const files = await bugReportFiles()
        expect(Object.keys(files).sort()).toEqual([
            'diagnostics.txt',
            'main.log',
            'main.previous.log',
        ])
        expect(files['main.log']).toContain('this launch')
        expect(files['main.previous.log']).toContain('last launch')
        for (const text of Object.values(files)) expectNothingPrivate(text)
    })

    it('leaves out a log that is not there, and every log when there is no file', async () => {
        expect(Object.keys(await bugReportFiles())).toEqual(['diagnostics.txt'])
        initLogFile(logFile)
        addLogEntry('info', 'main', 'hello')
        expect(Object.keys(await bugReportFiles()).sort()).toEqual(['diagnostics.txt', 'main.log'])
    })

    it("keeps a long log's last lines", async () => {
        initLogFile(logFile)
        const lines = Array.from({ length: MAX_ZIP_LOG_LINES + 10 }, (_, i) => `line ${i}`)
        await writeFile(logFile, lines.join('\n') + '\n')
        const kept = (await bugReportFiles())['main.log']!.trimEnd().split('\n')
        expect(kept).toHaveLength(MAX_ZIP_LOG_LINES)
        expect(kept[0]).toBe(`line 10`)
    })
})

describe('saving the zip', () => {
    it('starts the dialog in Downloads and writes nothing when cancelled', async () => {
        let asked = ''
        const saved = await SaveBugReport((defaultPath) => {
            asked = defaultPath
            return Promise.resolve(null)
        })
        expect(saved).toBe(false)
        expect(asked).toBe(path.join(dir, 'downloads', BUG_REPORT_FILE_NAME))
    })

    it('writes a zip of the report files where the user picked', async () => {
        initLogFile(logFile)
        addLogEntry('info', 'main', 'hello')
        const target = path.join(dir, 'report.zip')
        expect(await SaveBugReport(() => Promise.resolve(target))).toBe(true)
        const unzipped = unzipSync(new Uint8Array(await readFile(target)))
        const files = Object.fromEntries(
            Object.entries(unzipped).map(([name, bytes]) => [name, strFromU8(bytes)]),
        )
        expect(files).toEqual(await bugReportFiles())
    })

    it("refuses with the target named when it can't write there", async () => {
        const target = path.join(dir, 'missing folder', 'report.zip')
        await expect(SaveBugReport(() => Promise.resolve(target))).rejects.toMatchObject({
            constructor: AppError,
            key: 'errors.app.bugReport.saveFailed',
        })
    })
})
