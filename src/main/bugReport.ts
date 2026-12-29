// "Report a bug" (sc-86): the diagnostics and the log a report carries. The log holds no user
// data (logging/safeLog.ts); the telemetry scrubber over each line is a second net.
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { formatDiagnostics, type BugReportDetails, type Diagnostics } from '../shared/bugReport'
import { formatLogLine } from '../shared/logs'
import { AppError, type PickSavePath } from './handlers/shared'
import { GetLogs, previousLogFile } from './logging/logStore'
import { scrubText } from './telemetry/scrub'
import { osName } from './telemetry/telemetry'

type BugReportOptions = {
    version: string
    packaged: boolean
    /** Electron's `process.getSystemVersion()`: macOS's own version, where `os.release()` gives Darwin's. */
    systemVersion: string
    /** Where the zip's save dialog starts. */
    downloadsFolder: string
}

/** How many log lines "Copy diagnostics" carries. */
export const RECENT_LOG_LINES = 50

/** How many lines of each log file the zip keeps, so a long session still fits an issue attachment. */
export const MAX_ZIP_LOG_LINES = 10_000

export const BUG_REPORT_FILE_NAME = 'two weeks bug report.zip'

let options: BugReportOptions | null = null

/** Called once by main.ts, which knows the version, the build and the OS. */
export function initBugReport(next: BugReportOptions) {
    options = next
}

function current() {
    if (!options) throw new Error('initBugReport() has not been called')
    return options
}

function diagnostics(): Diagnostics {
    const { version, packaged, systemVersion } = current()
    return {
        appVersion: version,
        packaged,
        os: osName(),
        osVersion: systemVersion,
        arch: process.arch,
        electron: process.versions.electron ?? 'none',
        chrome: process.versions.chrome ?? 'none',
        node: process.versions.node,
    }
}

/** Each line on its own, since the scrubber caps its input's length. */
function scrubLog(text: string): string {
    return text
        .split('\n')
        .map((line) => scrubText(line))
        .join('\n')
}

function lastLines(text: string, count: number) {
    const lines = text.replace(/\n$/, '').split('\n')
    return lines.slice(-count).join('\n')
}

export async function GetBugReportDetails(): Promise<BugReportDetails> {
    const { entries } = await GetLogs()
    const recent = entries.slice(-RECENT_LOG_LINES).map(formatLogLine).join('\n')
    return { diagnostics: formatDiagnostics(diagnostics()), recentLog: scrubLog(recent) }
}

/** A file the zip leaves out when it doesn't exist, as the previous log does on a first launch. */
async function readIfThere(file: string) {
    try {
        return await readFile(file, 'utf8')
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null
        throw err
    }
}

/** The zip's files: the diagnostics and both launches' logs, scrubbed. */
export async function bugReportFiles(): Promise<Record<string, string>> {
    const files: Record<string, string> = {
        'diagnostics.txt': formatDiagnostics(diagnostics()) + '\n',
    }
    const { file } = await GetLogs()
    if (!file) return files
    for (const log of [file, previousLogFile(file)]) {
        const text = await readIfThere(log)
        if (text) files[path.basename(log)] = scrubLog(lastLines(text, MAX_ZIP_LOG_LINES)) + '\n'
    }
    return files
}

/** False when the dialog is cancelled. */
export async function SaveBugReport(pickSavePath: PickSavePath): Promise<boolean> {
    const target = await pickSavePath(path.join(current().downloadsFolder, BUG_REPORT_FILE_NAME))
    if (!target) return false
    const files = await bugReportFiles()
    const zip = zipSync(
        Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])),
    )
    try {
        await writeFile(target, zip)
    } catch (err) {
        console.warn('[bug report] not saved:', err)
        // A locked or read-only target is the user's to fix, not a bug to report.
        throw new AppError('errors.app.bugReport.saveFailed', { file: target })
    }
    return true
}
