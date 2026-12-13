// The header and letter keys of a document's front matter as the Details panel
// edits them (sc-412): read from parsed YAML, written back as whole entries
// through `withFrontMatterEntries`, so the markdown stays the only copy.
import type { ProfileLink } from '../models/userModels'
import type { DocumentKind } from './documents'
import { STARTER_PLACEHOLDERS, linkLines, scalar } from './documentStarters'

/** One-line keys, in the order the panel shows them. */
export const RESUME_DETAIL_KEYS = ['name', 'email', 'phone', 'location'] as const
export const LETTER_DETAIL_KEYS = ['date', 'recipient', 'recipient-title', 'company'] as const
export type DetailKey = (typeof RESUME_DETAIL_KEYS)[number] | (typeof LETTER_DETAIL_KEYS)[number]

export const detailKeysFor = (kind: DocumentKind): readonly DetailKey[] =>
    kind === 'cover-letter' ? [...RESUME_DETAIL_KEYS, ...LETTER_DETAIL_KEYS] : RESUME_DETAIL_KEYS

export type DocumentDetails = {
    values: Record<DetailKey, string>
    links: ProfileLink[]
    address: string[]
}

const text = (value: unknown) =>
    typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
        ? String(value)
        : value instanceof Date
          ? value.toISOString().slice(0, 10)
          : ''

const asList = (value: unknown): unknown[] =>
    value == null ? [] : Array.isArray(value) ? value : [value]

/** `[label](url)`, which two-weeks.lua also takes as a link. */
const MARKDOWN_LINK = /^\[([^\]]*)\]\(([^)\s]*)\)$/

/** A `links` item as a label and url: a bare url, a `text:`/`url:` pair or a markdown link. */
function readLink(item: unknown): ProfileLink {
    if (item && typeof item === 'object' && !(item instanceof Date)) {
        const pair = item as Record<string, unknown>
        return { label: text(pair.text), url: text(pair.url) }
    }
    const value = text(item).trim()
    const markdown = MARKDOWN_LINK.exec(value)
    return markdown ? { label: markdown[1]!, url: markdown[2]! } : { label: '', url: value }
}

export function readDetails(data: Record<string, unknown> | null): DocumentDetails {
    const keys = [...RESUME_DETAIL_KEYS, ...LETTER_DETAIL_KEYS]
    return {
        values: Object.fromEntries(keys.map((k) => [k, text(data?.[k])])) as Record<
            DetailKey,
            string
        >,
        links: asList(data?.links).map(readLink),
        address: asList(data?.address).map(text),
    }
}

/** A one-line key's entry; an empty value removes the key. */
export function detailEntry(key: DetailKey, value: string): [string, string[]] {
    const trimmed = value.trim()
    return [key, trimmed ? [`${key}: ${scalar(trimmed)}`] : []]
}

/** The links worth writing: a row with no url would fail the render, so it waits. */
export const writableLinks = (links: readonly ProfileLink[]) =>
    links.map((l) => ({ label: l.label.trim(), url: l.url.trim() })).filter((l) => l.url)

export function linksEntry(links: readonly ProfileLink[]): [string, string[]] {
    const kept = writableLinks(links)
    return ['links', kept.length ? ['links:', ...kept.flatMap(linkLines)] : []]
}

export const writableAddress = (lines: readonly string[]) =>
    lines.map((l) => l.trim()).filter(Boolean)

export function addressEntry(lines: readonly string[]): [string, string[]] {
    const kept = writableAddress(lines)
    return ['address', kept.length ? ['address:', ...kept.map((l) => `  - ${scalar(l)}`)] : []]
}

/** No name yet, or a starter's placeholder still in a field the panel shows: it opens by itself. */
export function needsDetails(details: DocumentDetails, kind: DocumentKind): boolean {
    const placeholders: readonly string[] = STARTER_PLACEHOLDERS
    const shown = detailKeysFor(kind).map((k) => details.values[k])
    const lines = kind === 'cover-letter' ? details.address : []
    return (
        !details.values.name.trim() ||
        [...shown, ...lines].some((v) => placeholders.includes(v.trim()))
    )
}

/** Moves item `from` to `to` in a copy; out of range changes nothing. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
    const next = [...list]
    if (to < 0 || to >= next.length || from < 0 || from >= next.length) return next
    next.splice(to, 0, ...next.splice(from, 1))
    return next
}
