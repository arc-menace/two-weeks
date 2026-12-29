// Collects main's console output and the window's console messages: appends
// each to a file a terminal can tail and keeps the recent ones for the log
// window, which can open after the lines it should show were written.
import {
    appendFileSync,
    closeSync,
    existsSync,
    mkdirSync,
    openSync,
    readSync,
    renameSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'node:fs'
import path from 'node:path'
import { AppError } from '../handlers/shared'
import {
    formatLogLine,
    type LogEntry,
    type LogLevel,
    type LogSnapshot,
    type LogSource,
} from '../../shared/logs'
import { safeMainMessage } from './safeLog'

/** Enough for a startup and some use; older lines are still in the file. */
export const LOG_BUFFER_SIZE = 2000

/** Per file, so the two together stay under twice this. */
export const MAX_LOG_BYTES = 2 * 1024 * 1024

/** An entry past this is cut, so one can't outgrow a file. */
export const MAX_ENTRY_LENGTH = 8000

/** Every file's first line. One without it is from a version that logged raw text (sc-139). */
export const LOG_HEADER = 'two weeks log: no user data\n'

let file: string | null = null
let fileBytes = 0
let entries: LogEntry[] = []
let nextId = 1
const listeners = new Set<(entry: LogEntry) => void>()

/** Starts a fresh file each launch, keeping the last one beside it, so a crash's lines survive the restart. */
export function initLogFile(target: string) {
    try {
        mkdirSync(path.dirname(target), { recursive: true })
        const previous = previousLogFile(target)
        attempt(() => isRawLog(previous) && rmSync(previous))
        // A raw one isn't kept: startFile overwrites it.
        const keep = attempt(() => existsSync(target) && !isRawLog(target))
        if (keep) attempt(() => renameSync(target, previous))
        // Couldn't be moved: this run goes on after it, since the last one may have crashed.
        if (keep && existsSync(target)) fileBytes = statSync(target).size
        else startFile(target)
        file = target
    } catch (err) {
        // Runs before startup's own error handling; the app works without the file.
        console.error('[logs] could not open the file:', err, target)
    }
}

/** For a file another program may hold open: the log goes on without the step. */
function attempt<T>(step: () => T): T | undefined {
    try {
        return step()
    } catch (err) {
        console.warn('[logs] an old log was not moved or deleted:', err)
        return undefined
    }
}

function startFile(target: string) {
    writeFileSync(target, LOG_HEADER)
    fileBytes = Buffer.byteLength(LOG_HEADER)
}

// Older versions logged whatever an error quoted, and "Open log folder" makes the files easy to send on.
function isRawLog(target: string) {
    if (!existsSync(target)) return false
    const start = Buffer.alloc(Buffer.byteLength(LOG_HEADER))
    const fd = openSync(target, 'r')
    try {
        readSync(fd, start)
    } finally {
        closeSync(fd)
    }
    return start.toString() !== LOG_HEADER
}

function appendLine(target: string, line: string) {
    const bytes = Buffer.byteLength(line)
    // Deleted mid-run: without its header the next launch would take it for a raw log.
    if (!existsSync(target)) startFile(target)
    if (fileBytes + bytes > MAX_LOG_BYTES) {
        try {
            renameSync(target, previousLogFile(target))
        } catch {
            // Held open by another program: starting over still keeps the size down.
        }
        startFile(target)
    }
    appendFileSync(target, line)
    fileBytes += bytes
}

export function previousLogFile(target: string) {
    const ext = path.extname(target)
    return `${target.slice(0, target.length - ext.length)}.previous${ext}`
}

/** `text` must already be safe to keep (safeLog.ts). */
export function addLogEntry(level: LogLevel, source: LogSource, text: string) {
    const message = text.length > MAX_ENTRY_LENGTH ? `${text.slice(0, MAX_ENTRY_LENGTH)}…` : text
    const entry: LogEntry = { id: nextId++, time: new Date().toISOString(), level, source, message }
    entries.push(entry)
    if (entries.length > LOG_BUFFER_SIZE) entries = entries.slice(-LOG_BUFFER_SIZE)
    if (file) {
        try {
            appendLine(file, formatLogLine(entry) + '\n')
        } catch {
            // A full disk or a removed folder shouldn't take logging down with it; the buffer still has it.
        }
    }
    for (const listener of listeners) listener(entry)
}

export function GetLogs(): Promise<LogSnapshot> {
    return Promise.resolve({ file, entries: [...entries] })
}

/** `open` is shell.openPath, which resolves to an error's text, or '' when it worked. */
export async function OpenLogFolder(open: (folder: string) => Promise<string>): Promise<void> {
    if (!file || (await open(path.dirname(file)))) throw new AppError('errors.app.logs.openFailed')
}

/** Returns the unsubscribe. */
export function onLogEntry(listener: (entry: LogEntry) => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
}

const CONSOLE_LEVELS = {
    log: 'info',
    info: 'info',
    debug: 'debug',
    warn: 'warn',
    error: 'error',
} as const

/** Tees console.* into the log. With `rawOutput` the terminal still gets the raw arguments, else only what the log keeps. */
export function captureConsole(target: Console, { rawOutput }: { rawOutput: boolean }) {
    for (const [method, level] of Object.entries(CONSOLE_LEVELS)) {
        const name = method as keyof typeof CONSOLE_LEVELS
        const original = target[name].bind(target)
        target[name] = (...args: unknown[]) => {
            const message = safeMainMessage(args)
            if (rawOutput) original(...args)
            else original(message)
            addLogEntry(level, 'main', message)
        }
    }
}

/** Test-only: forgets the file, entries and listeners. */
export function resetLogStore() {
    file = null
    fileBytes = 0
    entries = []
    nextId = 1
    listeners.clear()
}
