<template>
    <!-- One link for both states, like the job search button above it, so it holds its spot
         while the rail animates. -->
    <Transition name="goal-reveal">
        <RouterLink
            v-if="goal"
            to="/"
            class="hover:bg-paper flex flex-none items-center no-underline transition-colors"
            :class="collapsed ? 'h-10 w-10 rounded-full' : 'w-full rounded-lg px-2 py-2'"
            :aria-label="summary"
            :title="summary"
        >
            <svg v-if="collapsed" viewBox="0 0 40 40" class="h-10 w-10" aria-hidden="true">
                <circle cx="20" cy="20" :r="RADIUS" class="goal-track" />
                <circle
                    v-if="count > 0"
                    cx="20"
                    cy="20"
                    :r="RADIUS"
                    class="goal-fill"
                    transform="rotate(-90 20 20)"
                    :stroke-dasharray="CIRCUMFERENCE"
                    :stroke-dashoffset="CIRCUMFERENCE * (1 - progress)"
                />
                <text
                    x="20"
                    y="20"
                    class="goal-label"
                    text-anchor="middle"
                    dominant-baseline="central"
                >
                    {{ count }}
                </text>
            </svg>

            <span v-else class="block min-w-0 flex-1" aria-hidden="true">
                <span class="flex items-baseline justify-between gap-2">
                    <span class="text-ink-soft truncate text-xs">{{
                        GOAL_PERIOD_LABELS[period]
                    }}</span>
                    <span class="text-ink text-sm font-semibold tabular-nums">
                        {{ count }}<span class="text-ink-faint font-medium">/{{ shown }}</span>
                    </span>
                </span>
                <span class="bg-brand-100 mt-1.5 block h-1.5 overflow-hidden rounded-full">
                    <span
                        class="bg-brand-500 block h-full rounded-full transition-[width] duration-300"
                        :style="{ width: `${progress * 100}%` }"
                    ></span>
                </span>
                <span class="text-ink-faint mt-1 block truncate text-xs">{{ caption }}</span>
            </span>
        </RouterLink>
    </Transition>
</template>

<script setup lang="ts">
// The application goal on every page. Hidden with no goal: the rail is no place for a prompt.
import { computed, ref, watch } from 'vue'

import {
    GOAL_PERIOD_LABELS,
    goalProgress,
    goalRemaining,
    goalSummary,
    useGoalProgress,
} from '../../composables/goal'
import { formatNumber, t } from '../../i18n'

defineProps<{ collapsed: boolean }>()

const RADIUS = 16
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

const { goal, period, count, daysLeft } = useGoalProgress()

// The last goal set, so the bar keeps its numbers while it animates away after the goal is cleared.
const shown = ref(goal.value)
watch(goal, (value) => {
    if (value) shown.value = value
})

const progress = computed(() => (shown.value ? goalProgress(count.value, shown.value) : 0))
const summary = computed(() =>
    shown.value ? goalSummary(count.value, shown.value, period.value) : '',
)

const caption = computed(() => {
    const remaining = goalRemaining(count.value, shown.value ?? 0)
    // A met goal, or a day's goal, has no days left to count.
    if (count.value >= (shown.value ?? 0) || period.value === 'day') return remaining
    return t(
        'layout.sidebarGoal.captionDaysLeft',
        { remaining, count: formatNumber(daysLeft.value) },
        daysLeft.value,
    )
})
</script>

<style scoped>
/* Shrinks to nothing so the links below slide up rather than jump. The negative margin takes
   back the rail's 0.5rem gap, which would otherwise vanish in one step at the end. */
.goal-reveal-enter-active,
.goal-reveal-leave-active {
    interpolate-size: allow-keywords;
    overflow: hidden;
    transition:
        height 200ms ease,
        padding 200ms ease,
        margin-top 200ms ease,
        opacity 200ms ease;
}

.goal-reveal-enter-from,
.goal-reveal-leave-to {
    height: 0;
    padding-top: 0;
    padding-bottom: 0;
    margin-top: -0.5rem;
    opacity: 0;
}

.goal-track,
.goal-fill {
    fill: none;
    stroke-width: 4;
}

.goal-track {
    stroke: var(--color-brand-100);
}

.goal-fill {
    stroke: var(--color-brand-500);
    stroke-linecap: round;
    transition: stroke-dashoffset 0.4s ease;
}

.goal-label {
    fill: var(--color-ink);
    font-size: 13px;
    font-weight: 600;
}
</style>
