<template>
    <!-- Scrolls sideways rather than squeezing seven columns; the padding leaves room for shadows. -->
    <div class="-m-1 overflow-x-auto p-1">
        <div class="grid min-w-[46rem] grid-cols-7 gap-2">
            <section
                v-for="day in columns"
                :key="day.date.getTime()"
                class="rounded-card flex min-h-56 min-w-0 flex-col gap-1.5 p-2"
                :class="
                    day.isToday
                        ? 'bg-card shadow-card outline-brand-500 outline-2 outline-solid'
                        : day.isPast
                          ? 'bg-surface/60'
                          : 'bg-card shadow-card'
                "
                :aria-current="day.isToday ? 'date' : undefined"
            >
                <h3 class="flex items-baseline justify-between px-1 text-xs">
                    <span
                        class="font-semibold"
                        :class="day.isToday ? 'text-brand-600' : 'text-ink-soft'"
                    >
                        {{
                            day.isToday
                                ? $t('home.weekBoard.today')
                                : dateFormatter({ weekday: 'short' }).format(day.date)
                        }}
                    </span>
                    <span class="text-ink-faint font-normal tabular-nums">
                        {{ dateFormatter({ day: 'numeric' }).format(day.date) }}
                    </span>
                </h3>

                <button
                    v-for="chip in day.chips"
                    :key="chip.key"
                    type="button"
                    class="board-chip min-w-0 cursor-pointer rounded-md border-none p-1.5 text-start transition-colors"
                    :class="chip.ahead ? 'bg-brand-50' : 'bg-page'"
                    :title="chip.hover"
                    @click="open(chip.trackerId)"
                >
                    <span class="flex items-center gap-1.5 text-xs font-semibold">
                        <component
                            :is="chip.icon"
                            v-if="chip.icon"
                            class="h-3 w-3 shrink-0"
                            :style="{ color: statusShade(chip.color) }"
                            aria-hidden="true"
                        />
                        <span
                            v-else
                            class="h-2 w-2 shrink-0 rounded-full"
                            :style="{ background: statusShade(chip.color) }"
                            aria-hidden="true"
                        ></span>
                        <span class="truncate">{{ chip.title }}</span>
                    </span>
                    <span class="text-ink-soft block truncate text-[11px]">
                        {{ chip.subtitle }}
                    </span>
                    <span v-if="chip.time" class="text-ink-soft block text-[11px]">
                        {{ chip.time }}
                    </span>
                </button>

                <button
                    v-if="day.more"
                    type="button"
                    class="board-more text-ink-faint hover:text-brand-600 cursor-pointer border-none bg-transparent px-1 text-start text-xs underline-offset-2 hover:underline"
                    @click="showAll(day.date)"
                >
                    {{ $t('home.weekBoard.more', { count: formatNumber(day.more) }) }}
                </button>

                <button
                    v-if="day.isToday"
                    type="button"
                    class="text-brand-600 hover:bg-brand-50 border-brand-500 mt-auto flex cursor-pointer items-center justify-center gap-1 rounded-md border-[1px] border-dashed bg-transparent py-1.5 text-xs font-semibold transition-colors"
                    @click="emit('add')"
                >
                    <IconPlus class="h-2.5 w-2.5" aria-hidden="true" />
                    {{ $t('common.add') }}
                </button>
            </section>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, type Component } from 'vue'

import IconPaperPlane from '../../assets/icons/paper-plane.svg?component'
import IconPlus from '../../assets/icons/plus.svg?component'
import { formatClockTime } from '../../composables/eventDate'
import { applicationLabel, applicationTitle, useOpenApplication } from '../../composables/homeRows'
import { iconComponent } from '../../composables/icons'
import { dateFormatter, formatNumber, t } from '../../i18n'
import { isUpcomingStep, startOfDay, type BoardDay } from '../../shared/applicationStats'
import { statusShade } from '../../composables/statusColor'
import { DEFAULT_STATUS_COLOR } from '../../shared/applicationStatus'

const props = defineProps<{ days: BoardDay[]; autoComplete: boolean; now: Date }>()
const emit = defineEmits<{ add: [] }>()

// A day of bulk applying would otherwise set the height of the whole board.
const MAX_CHIPS = 6

const open = useOpenApplication()

/** The days whose "and N more" was clicked, by date. */
const expanded = ref(new Set<number>())
function showAll(day: Date) {
    expanded.value = new Set(expanded.value).add(day.getTime())
}

type Chip = {
    key: string
    trackerId: string
    title: string
    subtitle: string
    time: string | null
    icon: Component | null
    color: string
    /** Still to come, so it is tinted to stand out from what is done. */
    ahead: boolean
    hover: string
}

const columns = computed(() => {
    const today = startOfDay(props.now).getTime()
    return props.days.map((day) => {
        const steps: Chip[] = day.steps.map(({ tracker, status }) => {
            const label = applicationLabel(tracker)
            return {
                key: status.id,
                trackerId: tracker.id,
                title: status.status,
                subtitle: label,
                time: status.eventHasTime ? formatClockTime(status.eventDate!) : null,
                icon: iconComponent(status.icon),
                color: status.color ?? DEFAULT_STATUS_COLOR,
                // The same rule as "After this week", so a step whose time has passed is not tinted.
                ahead: isUpcomingStep(status, props.autoComplete, props.now),
                hover: `${status.status} · ${label}`,
            }
        })
        const sent: Chip[] = day.sent.map((tracker) => {
            return {
                key: tracker.id,
                trackerId: tracker.id,
                title: applicationTitle(tracker),
                subtitle:
                    tracker.jobListing.company?.name.trim() || t('home.weekBoard.unknownCompany'),
                time: null,
                icon: IconPaperPlane,
                color: 'var(--color-brand-600)',
                ahead: false,
                hover: `${t('home.weekBoard.sent')} · ${applicationLabel(tracker)}`,
            }
        })
        const chips = [...steps, ...sent]
        const shown = expanded.value.has(day.date.getTime()) ? chips.length : MAX_CHIPS
        return {
            date: day.date,
            isToday: day.date.getTime() === today,
            isPast: day.date.getTime() < today,
            chips: chips.slice(0, shown),
            more: Math.max(chips.length - shown, 0),
        }
    })
})
</script>

<style scoped>
.board-chip:hover,
.board-chip:focus-visible {
    background: var(--color-brand-100);
}
</style>
