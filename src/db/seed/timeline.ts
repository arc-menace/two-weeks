// Turns a listing's track into dated steps. Days are offsets from today, drawn
// from a generator seeded by the search's name, so a fresh database comes out
// the same every time relative to the day it was made.
import type { NewCompensation } from '../../models'
import type { Round, SeedListing } from './types'

/** The default `user.ghostedAfterDays`. Ghosted steps land this long after the
 *  last activity, the same day the sweep would have written them. */
const GHOST_AFTER_DAYS = 30

/** A search's span in days from today. A closed one ended with an accepted offer. */
export type SearchWindow = { start: number; end: number; closed: boolean }

export type Step = {
    status: string
    title: string | null
    day: number
    time: string
    /** A meeting, whose time the user would know; other steps are all-day. */
    timed: boolean
    compensation?: NewCompensation
    /** False for the user's own ask. */
    fromCompany?: boolean
}

export type Timeline = { postedDay: number; savedDay: number; savedTime: string; steps: Step[] }

export type Random = {
    int: (min: number, max: number) => number
    pick: <T>(items: readonly T[]) => T
}

/** mulberry32, seeded from a string hash. */
export function random(seedText: string): Random {
    let state = [...seedText].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261)
    const next = () => {
        state = (state + 0x6d2b79f5) | 0
        let t = Math.imul(state ^ (state >>> 15), 1 | state)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1))
    return { int, pick: (items) => items[int(0, items.length - 1)]! }
}

const SAVE_TIMES = ['08:40', '12:20', '19:45', '21:30']
const APPLY_TIMES = ['09:15', '13:05', '20:10', '22:40']
const MEETING_TIMES = ['09:30', '10:00', '11:00', '13:30', '14:00', '15:30']
const NEWS_TIMES = ['08:55', '11:42', '16:18', '17:03']
/** Passed as `extra`: only meetings are timed, whatever times they draw from. */
const MEETING = { timed: true }

export function planTimeline(
    listing: SeedListing<string>,
    searchRounds: Round[],
    w: SearchWindow,
    r: Random,
): Timeline {
    const rounds = listing.rounds ?? searchRounds
    // Everything but the offers stays clear of the last few days, so those
    // read as the latest news.
    const cap = w.end - 4
    const steps: Step[] = []

    const add = (status: string, title: string | null, day: number, times: string[], extra = {}) =>
        steps.push({
            status,
            title,
            day,
            time: r.pick(times),
            timed: false,
            ...extra,
        })
    const meetings = (from: number, list: Round[], min: number, max: number) => {
        let day = from
        for (const [status, title] of list) {
            day += r.int(min, max)
            add(status, title, day, MEETING_TIMES, MEETING)
        }
        return day
    }
    const ghost = (last: number) =>
        steps.push({
            status: 'Ghosted',
            title: null,
            day: last + GHOST_AFTER_DAYS,
            time: '00:00',
            timed: false,
        })
    const reject = (last: number) => add('Rejected', null, last + r.int(3, 10), NEWS_TIMES)
    const some = (n: number) => rounds.slice(0, n)

    let applied: number | null = null
    switch (listing.track) {
        case 'saved':
            break
        case 'applied':
            applied = r.int(cap - 20, cap)
            add('Applied', null, applied, APPLY_TIMES)
            if (w.closed) {
                add('Withdrawn', 'Withdrew after accepting another offer', w.end, NEWS_TIMES)
            } else if (listing.upcoming && rounds[0]) {
                add(rounds[0][0], rounds[0][1], w.end + r.int(3, 6), MEETING_TIMES, MEETING)
            }
            break
        case 'rejected':
            applied = r.int(w.start + 3, cap - 21)
            add('Applied', null, applied, APPLY_TIMES)
            add('Rejected', null, applied + r.int(4, 21), NEWS_TIMES)
            break
        case 'ghosted':
            applied = r.int(w.start + 3, cap - GHOST_AFTER_DAYS)
            add('Applied', null, applied, APPLY_TIMES)
            ghost(applied)
            break
        case 'interviewGhosted':
            applied = r.int(w.start + 3, cap - GHOST_AFTER_DAYS - 12)
            add('Applied', null, applied, APPLY_TIMES)
            ghost(meetings(applied, some(1), 5, 12))
            break
        case 'interviewRejected':
            applied = r.int(w.start + 3, cap - 22)
            add('Applied', null, applied, APPLY_TIMES)
            reject(meetings(applied, some(1), 5, 12))
            break
        case 'interviewsRejected': {
            const n = r.int(2, 3)
            applied = r.int(w.start + 3, cap - 9 * n - 10)
            add('Applied', null, applied, APPLY_TIMES)
            reject(meetings(applied, some(n), 4, 9))
            break
        }
        case 'interviewsGhosted': {
            const n = r.int(2, 3)
            applied = r.int(w.start + 3, cap - 9 * n - GHOST_AFTER_DAYS)
            add('Applied', null, applied, APPLY_TIMES)
            ghost(meetings(applied, some(n), 4, 9))
            break
        }
        case 'offer':
        case 'counter':
            applied = planOffer(listing, rounds, w, r, add)
            break
    }

    const savedDay =
        applied === null ? r.int(w.start, cap) : Math.max(w.start, applied - r.int(0, 4))
    return {
        postedDay: savedDay - r.int(0, 10),
        savedDay,
        savedTime: savedDay === applied ? SAVE_TIMES[0]! : r.pick(SAVE_TIMES),
        steps,
    }
}

/**
 * Works back from the offer so it lands where the track wants it: the latest
 * news in an open search, or the end of a closed one, where the counter is the
 * offer the user took and the plain offer is the one they turned down. In an
 * open search a counter with a `final` package has its answer: a revised offer
 * with a deadline. Without one it is still waiting. Returns the day applied.
 */
function planOffer(
    listing: SeedListing<string>,
    rounds: Round[],
    w: SearchWindow,
    r: Random,
    add: (
        status: string,
        title: string | null,
        day: number,
        times: string[],
        extra?: object,
    ) => void,
) {
    const counter = listing.track === 'counter'
    const revised = counter && !!listing.final
    const offerDay = w.end - (w.closed ? (counter ? 14 : 9) : revised ? 12 : counter ? 5 : 2)
    const gaps = rounds.map(() => r.int(4, 8))
    const applied = offerDay - gaps.reduce((a, b) => a + b, 0) - r.int(3, 7)
    add('Applied', null, applied, APPLY_TIMES)
    let day = applied
    rounds.forEach(([status, title], i) => {
        day += gaps[i]!
        add(status, title, day, MEETING_TIMES, MEETING)
    })

    const offer = { compensation: listing.offer }
    add('Offer Received', null, offerDay, NEWS_TIMES, offer)
    if (!counter) {
        if (w.closed) add('Withdrawn', 'Declined the offer', w.end - 2, NEWS_TIMES)
        else add('Offer Deadline', 'Respond by', w.end + r.int(4, 6), NEWS_TIMES)
        return applied
    }

    const ask = { compensation: listing.counter, fromCompany: false }
    add(
        'Counter Offer',
        listing.counterTitle ?? 'Asked for more base',
        offerDay + 4,
        APPLY_TIMES,
        ask,
    )
    if (w.closed) {
        add('Offer Received', 'Revised offer', w.end - 6, NEWS_TIMES, {
            compensation: listing.final,
        })
        add('Offer Accepted', null, w.end - 3, MEETING_TIMES, { compensation: listing.final })
    } else if (revised) {
        add('Offer Received', 'Revised offer', w.end - 2, NEWS_TIMES, {
            compensation: listing.final,
        })
        add('Offer Deadline', 'Respond by', w.end + r.int(3, 5), NEWS_TIMES)
    }
    return applied
}
