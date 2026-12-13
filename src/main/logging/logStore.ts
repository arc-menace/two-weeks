// Collects main's console output and the window's console messages: appends
// each to a file a terminal can tail and keeps the recent ones for the log
// window, which can open after the lines it should show were written.
import { appendFileSync, existsSync, mkdirSync, renameSync } from 'node:fs'
import path from 'node:path'
import { format } from 'node:util'
import {
    formatLogLine,
    type LogEntry,
    type LogLevel,
    type LogSnapshot,
    type LogSource,
} from '../../shared/logs'

/** Enough for a startup and some use; older lines are still in the file. */
export const LOG_BUFFER_SIZE = 2000

let file: string | null = null
let entries: LogEntry[] = []
let nextId = 1
const listeners = new Set<(entry: LogEntry) => void>()

/** Starts a fresh file each launch, keeping the last one beside it, so a crash's lines survive the restart. */
export function initLogFile(target: string) {
    try {
        mkdirSync(path.dirname(target), { recursive: true })
        if (existsSync(target)) renameSync(target, previousLogFile(target))
        file = target
    } catch (err) {
        // Runs before startup's own error handling; the app works without the file.
        console.error('[logs] could not open', target, err)
    }
}

export function previousLogFile(target: string) {
    const ext = path.extname(target)
    return `${target.slice(0, target.length - ext.length)}.previous${ext}`
}

export function addLogEntry(level: LogLevel, source: LogSource, message: string) {
    const entry: LogEntry = { id: nextId++, time: new Date().toISOString(), level, source, message }
    entries.push(entry)
    if (entries.length > LOG_BUFFER_SIZE) entries = entries.slice(-LOG_BUFFER_SIZE)
    if (file) {
        try {
            appendFileSync(file, formatLogLine(entry) + '\n')
        } catch {
            // A full disk or a removed folder shouldn't take logging down with it; the buffer still has it.
        }
    }
    for (const listener of listeners) listener(entry)
}

export function GetLogs(): Promise<LogSnapshot> {
    return Promise.resolve({ file, entries: [...entries] })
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

/** Tees console.* into the log, still printing to the terminal as before. */
export function captureConsole(target: Console = console) {
    for (const [method, level] of Object.entries(CONSOLE_LEVELS)) {
        const name = method as keyof typeof CONSOLE_LEVELS
        const original = target[name].bind(target)
        target[name] = (...args: unknown[]) => {
            original(...args)
            addLogEntry(level, 'main', format(...args))
        }
    }
}

/** Test-only: forgets the file, entries and listeners. */
export function resetLogStore() {
    file = null
    entries = []
    nextId = 1
    listeners.clear()
}
