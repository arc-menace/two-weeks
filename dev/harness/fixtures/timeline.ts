// The details page's timeline: a few events that fit, and enough to scroll with
// the first unfinished one off the right edge. Then the summary card's stepper.
import { defineComponent, h } from 'vue'

import ApplicationTimelineDetails from '../../../src/components/application/ApplicationTimelineDetails.vue'
import ApplicationTimelineSummary from '../../../src/components/application/ApplicationTimelineSummary.vue'
import type { ApplicationTrackerStatus } from '../../../src/models'
import { keyAt } from '../../../test/renderer/helpers/models'

const now = new Date()

function status(id: string, name: string, days: number, color: string | null) {
    return {
        id,
        status: name,
        title: null,
        icon: null,
        color,
        kind: null,
        eventDate: new Date(now.getTime() + days * 86_400_000),
        eventHasTime: false,
        eventDateSetAt: null,
        durationMinutes: null,
        location: null,
        contactMethod: null,
        // Offset, since keyAt takes a slot from 0 and past steps have negative days.
        position: keyAt(days + 100),
        completed: null,
        objectCreated: now,
        compensation: null,
        compensationFromCompany: true,
    } satisfies ApplicationTrackerStatus
}

const few = [
    status('a', 'Applied', -10, '#007b67'),
    status('b', 'Phone screen', -3, '#3a7bd5'),
    status('c', 'Onsite', 4, null),
]
const many = Array.from({ length: 10 }, (_, i) =>
    status(`m${i}`, `Step ${i}`, i - 8, i % 2 ? '#007b67' : null),
)

/** In a box styled like the details pane on ApplicationsPage. */
function inPane(trackerId: string, statuses: ApplicationTrackerStatus[]) {
    return h(
        'div',
        { class: 'bg-card rounded-card shadow-card p-page-gap' },
        h(ApplicationTimelineDetails, { trackerId, statuses, now }),
    )
}

export default defineComponent(
    () => () =>
        h('div', { class: 'flex max-w-176 flex-col gap-6' }, [
            inPane('few', few),
            inPane('many', many),
            h(
                'div',
                { class: 'bg-card rounded-card shadow-card max-w-80 p-4' },
                h(ApplicationTimelineSummary, { statuses: few, autoComplete: true, now }),
            ),
        ]),
)
