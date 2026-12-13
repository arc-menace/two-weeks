<template>
    <!-- Clicks taken on the card, so a click anywhere opens it, the heading's button among them (sc-662). -->
    <div
        class="tw-card-link bg-card rounded-card shadow-card text-ink w-full overflow-hidden text-start"
        @click="open"
    >
        <div class="flex flex-col gap-3 p-4">
            <div class="flex items-center gap-3">
                <CompanyLogo :company="company" :size="48" />

                <div class="min-w-0">
                    <h3 class="text-base leading-snug font-semibold">
                        <!-- Enter taken on keydown, as a native click from Ctrl/Cmd+Enter isn't reliable. -->
                        <button
                            type="button"
                            class="tw-card-target block w-full truncate"
                            :title="hint"
                            @keydown.enter.prevent="open"
                        >
                            {{ company.name }}
                        </button>
                    </h3>
                    <p class="truncate text-sm text-ink-soft">
                        {{ titleLine }}
                    </p>
                </div>
            </div>

            <div class="flex flex-col gap-1.5 text-sm">
                <span class="flex items-center gap-2">
                    <!-- Tinted with the status's own color, text left as ink so amber stays readable. -->
                    <span
                        class="flex min-w-0 items-center gap-1.5 rounded-md px-2 py-0.5 font-medium"
                        :style="{
                            background: `color-mix(in srgb, ${statusColor} 16%, transparent)`,
                        }"
                    >
                        <component
                            :is="statusIcon"
                            v-if="statusIcon"
                            class="h-3.5 w-3.5 shrink-0"
                            :style="{ color: statusColor }"
                            aria-hidden="true"
                        />
                        <span
                            v-else
                            class="h-2 w-2 shrink-0 rounded-full"
                            :style="{ background: statusColor }"
                            aria-hidden="true"
                        ></span>
                        <span class="truncate">{{ inPlay.status.status }}</span>
                    </span>
                    <span v-if="since" class="text-ink-soft shrink-0">{{ since }}</span>
                </span>
                <span v-if="inPlay.next" class="flex items-center gap-1.5">
                    <IconCalendar class="text-ink-faint h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span class="truncate">
                        {{ inPlay.next.title ?? inPlay.next.status }} · {{ nextWhen }}
                    </span>
                </span>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
// A company the user has an open application at in the current search: where that application
// stands and what is coming next.
import { computed } from 'vue'

import CompanyLogo from './CompanyLogo.vue'
import IconCalendar from '../../assets/icons/calendar.svg?component'
import { useCompanyOpen } from '../../composables/companyOpen'
import { formatClockTime, formatEventDate, relativeEventDay } from '../../composables/eventDate'
import { iconComponent } from '../../composables/icons'
import { formatNumber, t } from '../../i18n'
import type { Company } from '../../models'
import { addDays, isAfterToday, startOfDay } from '../../shared/applicationStats'
import { statusShade } from '../../composables/statusColor'
import { DEFAULT_STATUS_COLOR } from '../../shared/applicationStatus'
import type { InPlay } from '../../shared/companyList'

const props = defineProps<{
    company: Company
    inPlay: InPlay
    /** Shared down from the page so every card places "now" identically. */
    now: Date
}>()

const { open, hint } = useCompanyOpen(() => props.company)

const statusIcon = computed(() => iconComponent(props.inPlay.status.icon))
const statusColor = computed(() => statusShade(props.inPlay.status.color ?? DEFAULT_STATUS_COLOR))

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
</script>
