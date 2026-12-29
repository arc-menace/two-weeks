// Error text can carry job-search data, a home folder's user name or a row id, so none of it leaves unscrubbed.
import { RENDERER_CRASH_ORIGINS, type ErrorParts } from '../../shared/telemetry'

/** A crash as it is sent: scrubbed, with frames innermost first, as V8 lists them. */
export type CrashReport = {
    /** The error's class, such as `TypeError`. */
    type: string
    message: string
    frames: CrashFrame[]
    /** Where it was caught, from a fixed set. */
    origin: CrashOrigin
}

export type CrashFrame = {
    function: string | null
    /** App-relative (`.vite/build/main.js`), `node:` internals, or null when it was anywhere else. */
    file: string | null
    line: number | null
    column: number | null
}

export const CRASH_ORIGINS = [
    'main',
    'main-rejection',
    'ipc',
    'process-gone',
    ...RENDERER_CRASH_ORIGINS,
] as const
export type CrashOrigin = (typeof CRASH_ORIGINS)[number]

const MAX_MESSAGE = 300
const MAX_FRAMES = 50

// Opening quotes need a boundary before them, so the apostrophe in "can't" isn't one.
const QUOTED = [
    /(^|[\s([{:=,])'[^'\n]*'(?=$|[\s)\]},.;:!?])/g,
    /(^|[\s([{:=,])"[^"\n]*"(?=$|[\s)\]},.;:!?])/g,
    /(^|[\s([{:=,])`[^`\n]*`(?=$|[\s)\]},.;:!?])/g,
    /(^|[\s([{:=,])“[^”\n]*”/g,
]
const URL_PATTERN = /\b[a-z][a-z0-9+.-]*:\/\/[^\s'"<>]+|\bwww\.[^\s'"<>]+/gi
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g
// Any absolute path, to the end of the line: its folders can name a company and may hold spaces.
const ABSOLUTE_PATH = /(?:\b[a-z]:[\\/]|\\\\|(?<![\w.~-])\/(?=[^\s/]+\/))[^'"\n)]*/gi
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi

// Quotes first, so a quoted URL or path goes as one piece.
export function scrubText(text: string): string {
    let out = text
    for (const pattern of QUOTED) out = out.replace(pattern, '$1<quoted>')
    out = out
        .replace(URL_PATTERN, '<url>')
        .replace(EMAIL, '<email>')
        .replace(ABSOLUTE_PATH, '<path>')
        .replace(UUID, '<id>')
    return out.length > MAX_MESSAGE ? `${out.slice(0, MAX_MESSAGE)}…` : out
}

const ERROR_TYPE = /^[A-Za-z_$][\w$.]{0,59}$/
// No free text: a name with spaces could be a message line that looks like a frame.
const FUNCTION_NAME = /^(?:new )?[\w$.<>]{1,80}(?: \[as [\w$]+\])?$/
// `    at fn (file:1:2)`, `    at file:1:2`, `    at async fn (file:1:2)`.
const FRAME = /^\s*at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/
const FRAME_NO_LINE = /^\s*at (?:(.+?) \()?(.+?)\)?$/

/** Keeps the part of a frame's file that is the app's own code; anything else could be a user's path. */
export function appRelativeFile(file: string): string | null {
    if (file.startsWith('node:')) return file
    const slashed = file.replace(/\\/g, '/')
    for (const marker of ['app.asar/', '.vite/']) {
        const at = slashed.indexOf(marker)
        if (at !== -1) return slashed.slice(at)
    }
    // The dev renderer is served from localhost; its path is the source file's.
    const local = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(\/[^?#]*)/.exec(file)
    return local ? local[1]! : null
}

function frameOf(line: string): CrashFrame | null {
    const match = FRAME.exec(line) ?? FRAME_NO_LINE.exec(line)
    if (!match) return null
    const [, fn, file, row, column] = match
    const name = fn?.replace(/^async /, '').trim() ?? null
    return {
        function: name && FUNCTION_NAME.test(name) ? name : null,
        file: file ? appRelativeFile(file) : null,
        line: row ? Number(row) : null,
        column: column ? Number(column) : null,
    }
}

/** A V8 stack's frames, scrubbed, innermost first. */
export function parseStack(stack: string): CrashFrame[] {
    return stack
        .split('\n')
        .filter((line) => /^\s*at /.test(line))
        .slice(0, MAX_FRAMES)
        .map(frameOf)
        .filter((frame): frame is CrashFrame => frame !== null)
}

// The stack repeats the message first, and a message line can look like a frame.
// Found by its text, not `name: message`, since a class that sets its name late has another one in the stack.
function withoutMessage({ message }: ErrorParts, stack: string): string {
    const at = message ? stack.indexOf(message) : -1
    return at === -1 ? stack : stack.slice(at + message.length)
}

export function crashReportOf(parts: ErrorParts, origin: CrashOrigin): CrashReport {
    return {
        type: ERROR_TYPE.test(parts.name) ? parts.name : 'Error',
        message: scrubText(parts.message),
        frames: parts.stack ? parseStack(withoutMessage(parts, parts.stack)) : [],
        origin,
    }
}
