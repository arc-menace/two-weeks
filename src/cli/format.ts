// Output helpers and git-style id prefixes.
import { CliError } from './connection'

export { SHORT_ID_LENGTH, shortId } from '../shared/shortId'
const MIN_PREFIX_LENGTH = 4

/** An exact id or a unique prefix of one, like git. */
export function resolveId<T extends { id: string }>(
    rows: readonly T[],
    given: string,
    label: string,
    describe: (row: T) => string,
): T {
    const exact = rows.find((r) => r.id === given)
    if (exact) return exact
    if (given.length < MIN_PREFIX_LENGTH) {
        throw new CliError(
            `Give at least ${MIN_PREFIX_LENGTH} characters of the ${label} id`,
            2,
            'usage',
        )
    }
    const matches = rows.filter((r) => r.id.startsWith(given.toLowerCase()))
    if (matches.length === 1) return matches[0]!
    if (matches.length === 0) throw new CliError(`No ${label} with id ${given}`)
    throw severalMatch(matches, given, label, describe)
}

function severalMatch<T extends { id: string }>(
    matches: readonly T[],
    given: string,
    label: string,
    describe: (row: T) => string,
) {
    const list = matches.map((r) => `  ${r.id}  ${describe(r)}`).join('\n')
    return new CliError(`${given} matches more than one ${label}:\n${list}`)
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar day, as a date input writes it. */
export function day(date: Date | null): string {
    if (!date) return ''
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Local `yyyy-mm-dd hh:mm`. */
export function dayTime(date: Date): string {
    return `${day(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** `yyyy-mm-dd` as local midnight. */
export function parseDay(value: string): Date {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
    const date = match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null
    if (!date || day(date) !== value)
        throw new CliError(`Not a date: ${value} (use yyyy-mm-dd)`, 2, 'usage')
    return date
}

export function startOfToday(now = new Date()): Date {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

const MAX_CELL = 40

/** Columns padded to their widest cell; cells past MAX_CELL are cut with an ellipsis, except in
 *  the `whole` columns, such as a path the user types back. */
export function table(headers: string[], rows: string[][], whole: number[] = []): string {
    const cut = (cell: string, i: number) =>
        cell.length > MAX_CELL && !whole.includes(i) ? cell.slice(0, MAX_CELL - 1) + '…' : cell
    const all = [headers, ...rows].map((row) => row.map(cut))
    const widths = headers.map((_, i) => Math.max(...all.map((row) => row[i]!.length)))
    return all
        .map((row) =>
            row
                .map((cell, i) => cell.padEnd(widths[i]!))
                .join('  ')
                .trimEnd(),
        )
        .join('\n')
}

/** By exact name (any case) when only one row has it, else by id or prefix. */
export function byNameOrId<T extends { id: string }>(
    rows: readonly T[],
    given: string,
    label: string,
    nameOf: (row: T) => string,
): T {
    const key = given.trim().toLowerCase()
    const named = rows.filter((r) => nameOf(r).toLowerCase() === key)
    if (named.length === 1) return named[0]!
    if (named.length > 1 && !rows.some((r) => r.id.startsWith(key)))
        throw severalMatch(named, given, label, nameOf)
    return resolveId(rows, given, label, nameOf)
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
