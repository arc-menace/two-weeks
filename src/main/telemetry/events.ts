// An allowlist, so a field added at a call site can't leave unless it's declared here too.
import { getDomain } from 'tldts'
import { scrubText } from './scrub'

/** Each event's fields, all text for now; add a kind when an event needs a number. */
export const USAGE_EVENTS = {
    /** Which boards are worth a parser (sc-87). */
    'listing added': ['board'],
} as const satisfies Record<string, readonly string[]>

export type UsageEventName = keyof typeof USAGE_EVENTS
export type UsageProps<E extends UsageEventName> = Record<(typeof USAGE_EVENTS)[E][number], string>
export type SentProps = Record<string, string>

const MAX_TEXT = 100

export function isUsageEvent(name: string): name is UsageEventName {
    return Object.hasOwn(USAGE_EVENTS, name)
}

/** Renderer props are unchecked, so anything undeclared or not text is dropped rather than refused. */
export function scrubProps(name: UsageEventName, props: Record<string, unknown>): SentProps {
    const out: SentProps = {}
    for (const field of USAGE_EVENTS[name]) {
        const value = props[field]
        if (typeof value === 'string') out[field] = scrubText(value).slice(0, MAX_TEXT)
    }
    return out
}

/** Domain only, so ATS subdomains (`acme.greenhouse.io`) collapse and no path or query leaves. */
export function listingBoard(url: string | null): string {
    if (!url?.trim()) return 'none'
    // `other` is an address with no public domain: an IP or localhost.
    return getDomain(url.trim())?.toLowerCase() ?? 'other'
}
