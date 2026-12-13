<template>
    <section class="bg-card rounded-card shadow-card flex flex-col gap-3 p-4">
        <div class="flex items-center justify-between gap-2">
            <h2 class="text-base font-semibold">{{ $t('home.upcomingEvents.heading') }}</h2>
            <AppButton
                v-if="hasDatedSteps"
                variant="text"
                size="small"
                icon
                density="comfortable"
                :aria-label="$t('home.upcomingEvents.export')"
                :title="$t('home.upcomingEvents.export')"
                @click="openExporter"
            >
                <IconFileExport class="h-3.5 w-3.5" aria-hidden="true" />
            </AppButton>
        </div>
        <p v-if="exported" class="text-ink-soft -mt-2 text-xs">{{ exported }}</p>

        <ul v-if="events.length" class="m-0 flex list-none flex-col gap-1 p-0">
            <li
                v-for="{ tracker, status } in events"
                :key="status.id"
                class="flex items-center gap-1"
            >
                <button
                    type="button"
                    class="upcoming-row flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg border-none bg-transparent p-2 text-start transition-colors"
                    @click="open(tracker.id)"
                >
                    <div
                        class="bg-page flex w-11 shrink-0 flex-col items-center rounded-md py-1 leading-tight"
                    >
                        <span class="text-ink-soft text-[10px] font-semibold uppercase">
                            {{ dateFormatter({ month: 'short' }).format(status.eventDate!) }}
                        </span>
                        <span class="text-base font-semibold">
                            {{ dateFormatter({ day: 'numeric' }).format(status.eventDate!) }}
                        </span>
                    </div>

                    <div class="min-w-0 flex-1">
                        <p class="flex items-center gap-1.5 text-sm font-semibold">
                            <component
                                :is="iconComponent(status.icon)"
                                v-if="iconComponent(status.icon)"
                                class="h-3.5 w-3.5 shrink-0"
                                :style="{
                                    color: statusShade(status.color ?? DEFAULT_STATUS_COLOR),
                                }"
                                aria-hidden="true"
                            />
                            <span
                                v-else
                                class="h-2 w-2 shrink-0 rounded-full"
                                :style="{
                                    background: statusShade(status.color ?? DEFAULT_STATUS_COLOR),
                                }"
                                aria-hidden="true"
                            ></span>
                            <span class="truncate">{{ status.status }}</span>
                        </p>
                        <p class="text-ink-soft truncate text-xs">{{ subtitle(tracker) }}</p>
                        <!-- Under the name, not beside it: the card is a third of the page wide. -->
                        <p class="text-ink-soft truncate text-xs">{{ when(status) }}</p>
                    </div>
                </button>
                <AddToCalendarButton :status="status" :tracker="tracker" compact />
            </li>
        </ul>

        <p v-else class="text-ink-soft py-4 text-center text-sm">
            {{ $t('home.upcomingEvents.empty') }}
        </p>

        <ExportEventsDialog
            ref="exporter"
            :trackers="trackers"
            :auto-complete="autoComplete"
            :now="now"
            @exported="onExported"
        />
    </section>
</template>

<script setup lang="ts">
// The week board shows this week's steps, so Home feeds this only what comes after it. The card
// stays when that is nothing: "Export events" lives in its header.
import { computed, ref, useTemplateRef, watch } from 'vue'

import ExportEventsDialog from './ExportEventsDialog.vue'
import AddToCalendarButton from '../application/AddToCalendarButton.vue'
import IconFileExport from '../../assets/icons/file-export.svg?component'
import { formatClockTime } from '../../composables/eventDate'
import { applicationLabel as subtitle, useOpenApplication } from '../../composables/homeRows'
import { iconComponent } from '../../composables/icons'
import { dateFormatter, formatNumber, t } from '../../i18n'
import type { ApplicationTracker, ApplicationTrackerStatus } from '../../models'
import { statusShade } from '../../composables/statusColor'
import { DEFAULT_STATUS_COLOR } from '../../shared/applicationStatus'
import { addDays, startOfDay, type UpcomingEvent } from '../../shared/applicationStats'
import AppButton from '../ui/AppButton.vue'

const props = defineProps<{
    events: UpcomingEvent[]
    now: Date
    /** The active search's applications, for "Export events" (sc-424). */
    trackers: ApplicationTracker[]
    autoComplete: boolean
}>()

const open = useOpenApplication()

const exporter = useTemplateRef<InstanceType<typeof ExportEventsDialog>>('exporter')
const exported = ref<string | null>(null)

// Past steps can be exported too, so the button needs any dated step, not an upcoming one.
const hasDatedSteps = computed(() =>
    props.trackers.some((t) => t.statuses.some((s) => s.eventDate !== null)),
)

function onExported(count: number) {
    exported.value = t('home.upcomingEvents.exported', { count: formatNumber(count) }, count)
}

function openExporter() {
    exported.value = null
    exporter.value?.open()
}

// The note describes one export of these applications; a later edit or another search makes it stale.
watch(
    () => props.trackers,
    () => {
        exported.value = null
    },
)

function when(status: ApplicationTrackerStatus): string {
    const date = status.eventDate!
    const day = startOfDay(date)
    const today = startOfDay(props.now)
    const dayText =
        day.getTime() === today.getTime()
            ? t('home.upcomingEvents.today')
            : day.getTime() === addDays(today, 1).getTime()
              ? t('home.upcomingEvents.tomorrow')
              : dateFormatter({ weekday: 'short' }).format(date)
    return status.eventHasTime
        ? t('home.upcomingEvents.dayAndTime', { day: dayText, time: formatClockTime(date) })
        : dayText
}
</script>

<style scoped>
.upcoming-row:hover,
.upcoming-row:focus-visible {
    background: var(--color-page);
}

/* Inset: the rows sit flush in a card that clips anything outside them. */
.upcoming-row:focus-visible {
    outline-offset: -2px;
}
</style>
