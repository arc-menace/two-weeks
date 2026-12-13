// One line of the app's log, as the log window shows it and main.log stores it.
export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export type LogSource = 'main' | 'renderer'

export interface LogEntry {
    /** Increases by one per entry within a run. */
    id: number
    /** ISO timestamp. */
    time: string
    level: LogLevel
    source: LogSource
    message: string
}

export interface LogSnapshot {
    /** Null when the file couldn't be opened. */
    file: string | null
    entries: LogEntry[]
}

/** The file line for an entry; the log window shows the same fields. */
export function formatLogLine(entry: LogEntry): string {
    return `${entry.time} ${entry.level.toUpperCase().padEnd(5)} [${entry.source}] ${entry.message}`
}
