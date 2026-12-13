<template>
    <section class="bg-card rounded-card shadow-card flex flex-wrap items-center gap-4 p-4">
        <h2 class="text-sm font-semibold">
            {{ GOAL_PERIOD_LABELS[period] }}
            <span class="text-ink-soft font-normal"> · {{ goalRemaining(count, goal) }} </span>
        </h2>

        <div
            class="flex min-w-40 flex-1 gap-1"
            role="img"
            :aria-label="goalSummary(count, goal, period)"
        >
            <template v-if="goal <= MAX_PIPS">
                <span
                    v-for="pip in goal"
                    :key="pip"
                    class="h-3 flex-1 rounded-full transition-colors"
                    :class="pip <= count ? 'bg-brand-500' : 'bg-brand-100'"
                ></span>
            </template>
            <span v-else class="bg-brand-100 h-3 flex-1 overflow-hidden rounded-full">
                <span
                    class="bg-brand-500 block h-full rounded-full transition-[width] duration-300"
                    :style="{ width: `${goalProgress(count, goal) * 100}%` }"
                ></span>
            </span>
        </div>

        <p class="text-sm font-semibold tabular-nums">
            {{ count }}<span class="text-ink-faint font-medium">/{{ goal }}</span>
        </p>
    </section>
</template>

<script setup lang="ts">
import {
    GOAL_PERIOD_LABELS,
    goalProgress,
    goalRemaining,
    goalSummary,
} from '../../composables/goal'
import type { GoalPeriod } from '../../models'

defineProps<{ count: number; goal: number; period: GoalPeriod }>()

// One pip per application reads at a glance; past this they are too thin to count.
const MAX_PIPS = 20
</script>
