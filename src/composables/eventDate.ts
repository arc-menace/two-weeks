// How the two timelines print an event's date.
import { DEFAULT_EVENT_MINUTES } from '../shared/calendar'
import { dateFormatter, formatDate, formatRelativeTime, t } from '../i18n'

/** Day and month, plus the year only when it is not this one — a job search
 *  runs for months, not years, so the year is noise on nearly every row. */
export function formatEventDate(date: Date, now: Date) {
    return formatDate(date, {
        month: 'short',
        day: 'numeric',
        ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
    })
}

const timeFormat = () => dateFormatter({ hour: 'numeric', minute: '2-digit' })

/** "10:00 AM". Shared so Home and the timeline print a step's time alike. */
export function formatClockTime(date: Date) {
    return timeFormat().format(date)
}

/** "10:00 AM – 11:00 AM", with the export's default length when none is set. */
export function formatEventTime(start: Date, durationMinutes: number | null) {
    const end = new Date(start.getTime() + (durationMinutes ?? DEFAULT_EVENT_MINUTES) * 60_000)
    return timeFormat().formatRange(start, end)
}

/** "today", "in 5 days", "2 days ago". Counted in calendar days, so a 10am
 *  interview tomorrow reads as tomorrow at 4pm today. */
export function relativeEventDay(date: Date, now: Date) {
    const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
    return formatRelativeTime(Math.round((day(date) - day(now)) / 86_400_000), 'day')
}

/** "Since Oct 3" while open, "Oct 3 – Dec 1" once ended. */
export function formatJobSearchDates(
    search: { startDate: Date | null; endDate: Date | null },
    now: Date,
) {
    const start = search.startDate ? formatEventDate(search.startDate, now) : null
    const end = search.endDate ? formatEventDate(search.endDate, now) : null
    if (!end)
        return start
            ? t('composables.eventDate.since', { date: start })
            : t('composables.eventDate.noStartDate')
    return t('composables.eventDate.range', { start: start ?? '?', end })
}
