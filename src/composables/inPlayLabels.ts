// What an In play card and row say about the application they speak for.
import { computed } from 'vue'

import { formatClockTime, formatEventDate, relativeEventDay } from './eventDate'
import { formatNumber, t } from '../i18n'
import { addDays, isAfterToday, startOfDay } from '../shared/applicationStats'
import type { InPlay } from '../shared/companyList'

export function useInPlayLabels(props: Readonly<{ inPlay: InPlay; now: Date }>) {
    const titleLine = computed(() => {
        const title =
            props.inPlay.tracker.jobListing.jobTitle.trim() || t('company.inPlayCard.untitled')
        const others = props.inPlay.others
        return others
            ? t('company.inPlayCard.titleAndMore', { title, count: formatNumber(others) })
            : title
    })

    /** "6 days ago": how long the application has sat at its current step. */
    const since = computed(() => {
        const { eventDate, objectCreated } = props.inPlay.status
        const date = eventDate ?? objectCreated
        // A step marked done but dated ahead would read "in 3 days".
        return isAfterToday(date, props.now) ? '' : relativeEventDay(date, props.now)
    })

    const nextWhen = computed(() => {
        const next = props.inPlay.next
        if (!next?.eventDate) return ''
        const day = startOfDay(next.eventDate).getTime()
        const today = startOfDay(props.now)
        const dayText =
            day === today.getTime()
                ? t('company.inPlayCard.today')
                : day === addDays(today, 1).getTime()
                  ? t('company.inPlayCard.tomorrow')
                  : formatEventDate(next.eventDate, props.now)
        return next.eventHasTime
            ? t('company.inPlayCard.dayAndTime', {
                  day: dayText,
                  time: formatClockTime(next.eventDate),
              })
            : dayText
    })

    return { titleLine, since, nextWhen }
}
