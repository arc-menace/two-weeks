// What a command declares, so index.ts can dispatch, check usage before
// connecting, and print help without knowing any command itself.
import { readFile } from 'node:fs/promises'
import type { ParseArgsConfig } from 'node:util'
import { CliError, type Connection } from './connection'
import { parseDay } from './format'

/** `image` is a PNG's path, which MCP sends as a picture. */
export type Output = { data: unknown; text: string; image?: string }

export type Options = NonNullable<ParseArgsConfig['options']>
export type Values = Record<string, string | boolean | (string | boolean)[] | undefined>

export type Command = {
    /** The words that pick it, then its positionals: `apps edit <id>`, `steps done <id...>`, `[id]` optional. */
    usage: string
    summary: string
    /** Option lines printed indented under the summary. */
    help?: string
    options?: Options
    run: (app: Connection, args: string[], values: Values) => Promise<Output>
}

/** The words before the first placeholder. */
export const pathOf = (command: Command) => command.usage.split(' ').filter((w) => !/^[<[]/.test(w))

/** The positional placeholders: `<id>`, `[term]`, `<stepIds...>`. */
export const placeholders = (command: Command) =>
    command.usage.split(' ').filter((w) => /^[<[]/.test(w))

export const isVariadic = (slot: string) => slot.endsWith('...>') || slot.endsWith('...]')

/** Throws a usage error when the positionals don't fit the placeholders. */
export function checkArity(command: Command, args: string[]) {
    const slots = placeholders(command)
    const variadic = slots.some(isVariadic)
    const required = slots.filter((s) => s.startsWith('<')).length
    if (args.length < required) {
        const missing = slots.filter((s) => s.startsWith('<'))[args.length]!
        throw new CliError(`Missing ${missing.replace(/[<>.]/g, '')}`, 2, 'usage')
    }
    if (!variadic && args.length > slots.length)
        throw new CliError(`Unexpected argument: ${args[slots.length]}`, 2, 'usage')
}

export function usageError(message: string): never {
    throw new CliError(message, 2, 'usage')
}

// Edit flags: left out leaves a field alone, an empty value clears it.

/** Trimmed text, null for an empty value, undefined when not given. */
export function textValue(values: Values, name: string): string | null | undefined {
    const value = values[name]
    if (value === undefined) return undefined
    if (typeof value !== 'string') usageError(`--${name} takes a value`)
    return value.trim() || null
}

/** A whole number, null for an empty value. */
export function intValue(
    values: Values,
    name: string,
    bounds: { min?: number; max?: number } = {},
): number | null | undefined {
    const text = textValue(values, name)
    if (text == null) return text
    const n = Number(text)
    if (!Number.isInteger(n)) usageError(`--${name} must be a whole number`)
    if (bounds.min !== undefined && n < bounds.min)
        usageError(`--${name} must be at least ${bounds.min}`)
    if (bounds.max !== undefined && n > bounds.max)
        usageError(`--${name} must be at most ${bounds.max}`)
    return n
}

/** `yyyy-mm-dd` as local midnight, null for an empty value. */
export function dayValue(values: Values, name: string): Date | null | undefined {
    const text = textValue(values, name)
    return text == null ? text : parseDay(text)
}

/** One of `allowed` (any case), null for an empty value. */
export function choiceValue<T extends string>(
    values: Values,
    name: string,
    allowed: readonly T[],
): T | null | undefined {
    const text = textValue(values, name)
    if (text == null) return text
    const match = allowed.find((a) => a.toLowerCase() === text.toLowerCase())
    if (!match) usageError(`--${name} must be one of: ${allowed.join(', ')}`)
    return match
}

/** Repeatable string flag, comma lists split too; [] for one empty value. */
export function listValue(values: Values, name: string): string[] | undefined {
    const value = values[name]
    if (value === undefined) return undefined
    const all = (Array.isArray(value) ? value : [value]).map(String)
    return all
        .flatMap((v) => v.split(','))
        .map((v) => v.trim())
        .filter(Boolean)
}

/** `--x` and `--no-x` as true/false; undefined when neither is given. */
export function flagPair(values: Values, on: string, off: string): boolean | undefined {
    if (values[on] && values[off]) usageError(`Give --${on} or --${off}, not both`)
    return values[on] ? true : values[off] ? false : undefined
}

let stdinFree = true

/** Under `two-weeks mcp` stdin carries the protocol, so `-` can't mean it. */
export function reserveStdin(reserved = true) {
    stdinFree = !reserved
}

/** Markdown from a file, or stdin for `-`. */
export async function readText(source: string): Promise<string> {
    if (source === '-' && !stdinFree)
        throw new CliError('Stdin is not available here; give a file path instead of -', 2, 'usage')
    if (source !== '-') {
        try {
            return await readFile(source, 'utf8')
        } catch (err) {
            throw new CliError(`Couldn't read ${source}: ${(err as Error).message}`, 2, 'usage')
        }
    }
    const chunks: Buffer[] = []
    for await (const chunk of process.stdin) chunks.push(chunk as Buffer)
    return Buffer.concat(chunks).toString('utf8')
}

/** Markdown from `--<name> <path|->`, null for an empty value. */
export async function textFileValue(values: Values, name: string) {
    const value = values[name]
    if (value === undefined) return undefined
    if (typeof value !== 'string') usageError(`--${name} takes a file path, or - for stdin`)
    if (!value.trim()) return null
    return (await readText(value)).trim() || null
}

/** Cascading deletes need --yes; `what` says what else goes, e.g. "its 3 timeline steps". */
export function requireYes(values: Values, what: string) {
    if (!values.yes) usageError(`This also deletes ${what}. Run again with --yes to delete.`)
}

export const YES: Options = { yes: { type: 'boolean' } }

/** The command that undoes a delete, printed by every delete and kept in --json. */
export function undoLine(kind: string, id: string, extra: string[] = []) {
    const { argv, text } = restoreCommand(kind, id, extra)
    return { restore: argv, text: `Undo with: ${text}` }
}

/** `two-weeks restore ...` as argv and as a line to paste into a shell. */
export function restoreCommand(kind: string, id: string, extra: string[] = []) {
    const argv = ['restore', kind, id, ...extra]
    const quoted = argv.map((a) => (/^[\w.:-]+$/.test(a) ? a : `'${a.replace(/'/g, `'\\''`)}'`))
    return { argv, text: `two-weeks ${quoted.join(' ')}` }
}
