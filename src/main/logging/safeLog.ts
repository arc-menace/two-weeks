// What a console call may put in the log (docs/structure.md, "Logs"). An allowlist: the app's own
// tagged text, an error's type, code and frames, and the fixed wording of messages it knows go in;
// any other text could be the user's.
import { getSystemErrorMap } from 'node:util'
import { errorParts } from '../../shared/telemetry'
import {
    appRelativeFile,
    crashReportOf,
    parseStack,
    scrubText,
    type CrashFrame,
} from '../telemetry/scrub'

export const WITHHELD = '(text withheld)'

const MAX_FRAMES = 12
const MAX_CAUSES = 4

// Only the app's own calls start with a tag; a library's text could quote anything.
const TAGGED = /^\[[\w .:-]{1,40}\]/

// Messages with a known form, each with what the log keeps of it: the fixed wording, never a value.
// Every pattern runs to the end of the message, so nothing can follow the part that was recognized.
const SQLITE = String.raw`^(?:SQLITE_\w+: )?(?:SQLite error: )?`
const KNOWN_MESSAGES: [pattern: RegExp, kept: string][] = [
    // V8. The property can be a key the user typed.
    [
        /^(Cannot (?:read|set) properties of (?:undefined|null)) \((reading|setting) .*\)$/s,
        '$1 ($2 <redacted>)',
    ],
    // Not "is not a constructor", which can name the value itself.
    [/^([\w$.]{1,80} is not (?:a function|defined|iterable))$/, '$1'],
    // Node's lookup failures, whose errno its own table files under another code.
    [/^getaddrinfo (ENOTFOUND|EAI_AGAIN)\b.*$/s, 'getaddrinfo $1 <redacted>'],
    [
        /^(Maximum call stack size exceeded|Invalid time value|Invalid URL|fetch failed|Unexpected end of JSON input)$/,
        '$1',
    ],
    // JSON.parse quotes the start of what it was given.
    [/^Unexpected token .* is not valid JSON$/s, 'Unexpected token <redacted> is not valid JSON'],
    [/^".*" is not valid JSON$/s, '<redacted> is not valid JSON'],
    [
        /^((?:Expected (?:property name or '}'|double-quoted property name|',' or '}' after property value|',' or ']' after array element|':' after property name)|Unterminated string|Unexpected number|Bad control character in string literal|Bad escaped character|Bad Unicode escape) in JSON at position \d+(?: \(line \d+ column \d+\))?)$/,
        '$1',
    ],
    [
        /^(Unexpected non-whitespace character after JSON at position \d+(?: \(line \d+ column \d+\))?)$/,
        '$1',
    ],
    // SQLite names tables and columns, never what is in them.
    [
        new RegExp(
            `${SQLITE}((?:UNIQUE|NOT NULL) constraint failed: \\w+\\.\\w+(?:, \\w+\\.\\w+)*)$`,
        ),
        '$1',
    ],
    // An index on an expression, such as lower(name), is named instead of its columns.
    [new RegExp(`${SQLITE}(UNIQUE constraint failed: index '\\w+')$`), '$1'],
    [new RegExp(`${SQLITE}(FOREIGN KEY constraint failed)$`), '$1'],
    [new RegExp(`${SQLITE}(CHECK constraint failed: \\w+)$`), '$1'],
    [new RegExp(`${SQLITE}CHECK constraint failed: .*$`, 's'), 'CHECK constraint failed'],
    [new RegExp(`${SQLITE}(no such (?:table|column): [\\w.]+)$`), '$1'],
    [
        new RegExp(
            `${SQLITE}(database is locked|disk I/O error|database or disk is full|database disk image is malformed)$`,
        ),
        '$1',
    ],
    // The app's own. A new one is withheld until it matches a line here.
    [/^(Error invoking remote method '[\w:]{1,60}').*$/s, '$1'],
    [/^(\w{1,40} insert returned no row)$/, '$1'],
    [/^insert of \S+ returned no row$/, 'insert of <redacted> returned no row'],
    [/^(\w{1,40}) \S+ (not found after (?:update|write|create))$/, '$1 <redacted> $2'],
    [/^(init\w{1,40}\(\) has not been called)$/, '$1'],
    [
        /^([a-z ]{1,40} not (?:initialized|started) — call \w{1,40}\(\w*\) (?:first|after the migrations))$/,
        '$1',
    ],
    [/^((?:user|device settings) row missing: createSingletonRows runs at startup)$/, '$1'],
    [/^((?:Sentry|Aptabase|GitHub) answered \d{3})$/, '$1'],
    [/^(an uncancelled [a-z ]{1,20} resolved null)$/, '$1'],
    [
        /^(writeTransaction inside another — pass its tx instead|vacuum inside a writeTransaction|(?:the )?session has ended|a turn is already running|empty model listing|not a research job list|SEC ticker table unreadable|message too large)$/,
        '$1',
    ],
]

function safeMessage(message: string): string {
    for (const [pattern, kept] of KNOWN_MESSAGES) {
        if (pattern.test(message)) return message.replace(pattern, kept)
    }
    return message ? '(message withheld)' : ''
}

const MAX_QUERY = 500

/** A failed Drizzle query. Its values are bound, so the SQL holds only the schema's names. */
function queryMessage(error: Error): string | null {
    const { query } = error as Error & { query?: unknown }
    if (error.name !== 'DrizzleQueryError' || typeof query !== 'string') return null
    // Quoted literals are the app's constants today; redacted so an inlined value could never show.
    const sql = query.replace(/'(?:[^']|'')*'/g, '<redacted>')
    const cut = sql.length > MAX_QUERY ? `${sql.slice(0, MAX_QUERY)}…` : sql
    return `Failed query: ${cut} params: <redacted>`
}

/** A failed file, process or network call, worded from Node's own table rather than the message. */
function systemMessage(error: Error): string | null {
    const { errno, code, syscall, path, dest } = error as Error & Record<string, unknown>
    const known = typeof errno === 'number' ? getSystemErrorMap().get(errno) : undefined
    if (!known || known[0] !== code) return null
    // A failed spawn's syscall holds the command's path after the word.
    const call = typeof syscall === 'string' ? /^[a-z]{1,20}\b/i.exec(syscall)?.[0] : undefined
    const paths = [path, dest].filter((value) => typeof value === 'string').map(() => '<path>')
    return [
        `${known[0]}: ${known[1]}${call ? `, ${call}` : ''}`,
        ...(paths.length ? [paths.join(' -> ')] : []),
    ].join(' ')
}

// Stricter than a crash report's: text after an error's first line can be shaped like a frame, and
// dev serves files outside the repo from /@fs/<their path>.
const APP_FILE =
    /^(?:node:[a-z_/]+|(?:app\.asar\/)?\.vite\/[\w./@-]+|\/(?:src|node_modules)\/[\w./@-]+)$/

function appFile(file: string | null): string | null {
    return file && APP_FILE.test(file) ? file : null
}

function frameLines(frames: CrashFrame[]): string[] {
    return frames
        .filter((frame) => appFile(frame.file))
        .slice(0, MAX_FRAMES)
        .map(({ function: fn, file, line, column }) => {
            return `    at ${fn ?? '<anonymous>'} (${file}:${line ?? 0}:${column ?? 0})`
        })
}

/** The fields that say which failure it was without quoting it. */
function details(error: Error): string[] {
    const { code, status, key } = error as Error & Record<string, unknown>
    const out: string[] = []
    if (typeof code === 'string' && /^[A-Z][A-Z0-9_]{1,60}$/.test(code)) out.push(code)
    if (typeof status === 'number') out.push(`status ${status}`)
    // An AppError's catalog key names it; its message can carry the user's text.
    if (typeof key === 'string' && /^errors\.[\w.]{1,100}$/.test(key)) out.push(key)
    return out
}

/** An error's type, code, redacted message, app frames and causes. */
export function describeError(error: Error): string {
    const lines: string[] = []
    let current: unknown = error
    for (let depth = 0; current instanceof Error && depth < MAX_CAUSES; depth++) {
        const { type, frames } = crashReportOf(errorParts(current), 'main')
        const system = systemMessage(current)
        const head = [type, ...(system ? [] : details(current))].join(' ')
        const message = system ?? queryMessage(current) ?? safeMessage(current.message)
        lines.push(`${depth ? 'caused by ' : ''}${head}${message ? `: ${message}` : ''}`)
        lines.push(...frameLines(frames))
        current = current.cause
    }
    return lines.join('\n')
}

function safeValue(value: unknown): string {
    if (value instanceof Error) return describeError(value)
    if (value === null || value === undefined) return String(value)
    if (typeof value === 'number' || typeof value === 'boolean') return String(value)
    return WITHHELD
}

/** One main console call as the log keeps it: the first argument is the app's own text, the rest are values. */
export function safeMainMessage(args: unknown[]): string {
    const [first, ...rest] = args
    const head =
        typeof first === 'string' && TAGGED.test(first) ? scrubText(first) : safeValue(first)
    return [head, ...rest.map(safeValue)].join(' ')
}

const ERROR_HEAD =
    /^(Uncaught (?:\(in promise\) )?)?([A-Z]\w{0,50}(?:Error|Exception)|Error)\b(?:: ([^\n]*))?/

/**
 * A renderer console message, which arrives as one string: its tagged text up to the first colon,
 * then what can be told of the error after it.
 */
export function safeRendererMessage(message: string, sourceId = '', line = 0): string {
    const tagged = TAGGED.test(message) ? /^\[[^\]]+\][^:\n]*/.exec(message)![0] : ''
    const rest = message.slice(tagged.length).replace(/^:\s*/, '')
    const parts = tagged ? [scrubText(tagged.trim())] : []
    const error = ERROR_HEAD.exec(rest)
    if (error) {
        const [, uncaught = '', type, text = ''] = error
        const detail = safeMessage(text)
        parts.push(`${uncaught}${type}${detail ? `: ${detail}` : ''}`)
    } else if (rest) parts.push(WITHHELD)
    const file = appFile(appRelativeFile(sourceId))
    if (file) parts.push(`(${file}:${line})`)
    // A frame has to be in the app's files, which no message text can pass for without naming one.
    const frames = error ? frameLines(parseStack(rest.slice(error[0].length))) : []
    return [parts.join(' '), ...frames].join('\n')
}
