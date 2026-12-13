// A listing's commute (sc-322): the bounds on a company location's one-way
// figures, the round-trip and weekly totals, and the map links that let the user
// look a drive up themselves. Nothing here calls a routing service; see
// docs/companies.md.
//
// Same import rules as ipcContract.ts: no electron, no node, no drizzle.
import { formatNumber, t } from '../i18n'

export const MAX_COMMUTE_MINUTES = 600
export const MAX_COMMUTE_MILES = 1000

/** Five because a listing marked onsite with no day count means every workday. */
export const ONSITE_WORKDAYS = 5

export function isValidCommuteMinutes(value: number): boolean {
    return Number.isInteger(value) && value >= 0 && value <= MAX_COMMUTE_MINUTES
}

export function isValidCommuteMiles(value: number): boolean {
    return Number.isInteger(value) && value >= 0 && value <= MAX_COMMUTE_MILES
}

/** Only onsite and hybrid jobs have a place to commute to. */
export function hasCommute(workplaceType: string | null): boolean {
    return workplaceType === 'onsite' || workplaceType === 'hybrid'
}

/** Days a week the job is commuted to, or null when the listing doesn't say. */
export function commuteDaysPerWeek(
    workplaceType: string | null,
    onsiteDaysPerWeek: number | null,
): number | null {
    if (!hasCommute(workplaceType)) return null
    if (onsiteDaysPerWeek !== null) return onsiteDaysPerWeek
    return workplaceType === 'onsite' ? ONSITE_WORKDAYS : null
}

/** Minutes a week there and back, or null without a one-way time or a day count. */
export function weeklyCommuteMinutes(oneWayMinutes: number | null, days: number | null) {
    return oneWayMinutes === null || days === null ? null : oneWayMinutes * 2 * days
}

/** "45 min", "1h", "3h 20m". */
export function formatCommuteMinutes(minutes: number): string {
    if (minutes < 60) return t('shared.commute.minutes', { minutes: formatNumber(minutes) })
    const hours = formatNumber(Math.floor(minutes / 60))
    const rest = minutes % 60
    return rest
        ? t('shared.commute.hoursMinutes', { hours, minutes: formatNumber(rest) })
        : t('shared.commute.hours', { hours })
}

export const formatCommuteMiles = (miles: number) =>
    t('shared.commute.miles', { count: formatNumber(miles) }, miles)

/** Mondays and Fridays run light, so a Tuesday stands for a usual commute. */
const TYPICAL_WEEKDAY = 2

/**
 * The next Tuesday at `hour`:00 local time after `now`. Today counts when it is
 * Tuesday and the hour hasn't passed, since Google treats a past time as "now".
 */
export function nextTypicalCommute(now: Date, hour: number): Date {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour)
    let ahead = (TYPICAL_WEEKDAY - at.getDay() + 7) % 7
    if (ahead === 0 && at <= now) ahead = 7
    // Set through the date rather than adding milliseconds, so a DST change keeps the hour.
    at.setDate(at.getDate() + ahead)
    return at
}

export const ARRIVE_HOUR = 8
export const LEAVE_HOUR = 17

/** Google's own encoding of a wall-clock time: the local fields read as if they were UTC. */
function wallClockSeconds(at: Date): number {
    return (
        Date.UTC(at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes()) /
        1000
    )
}

/**
 * Driving directions in Google Maps set to arrive by or leave at `at`.
 *
 * The documented Maps URL (`api=1`) has no time, so this uses the `data=`
 * encoding the Maps site writes into its own address bar. It is undocumented: if
 * Google stops reading it the link still opens, just on "leave now".
 * `!6e1` is arrive by and `!6e0` leave at, `!7e2` marks the time as local, and
 * `!3e0` is driving.
 */
export function googleMapsCommuteUrl(
    from: string,
    to: string,
    mode: 'arrive' | 'leave',
    at: Date,
): string {
    const place = (address: string) => encodeURIComponent(address.trim())
    const when = `!6e${mode === 'arrive' ? 1 : 0}!7e2!8j${wallClockSeconds(at)}`
    return `https://www.google.com/maps/dir/${place(from)}/${place(to)}/data=!4m6!4m5!2m3${when}!3e0`
}

/** Driving directions in the Maps app on macOS. Its url scheme takes no time. */
export function appleMapsCommuteUrl(from: string, to: string): string {
    const params = new URLSearchParams({ saddr: from.trim(), daddr: to.trim(), dirflg: 'd' })
    return `maps://?${params.toString()}`
}
