<template>
    <section class="bg-card rounded-card shadow-card flex flex-col gap-3 p-4">
        <header class="flex flex-wrap items-start gap-3">
            <div class="me-auto">
                <h2 class="text-base font-semibold">{{ $t('home.activityChart.heading') }}</h2>
                <p class="text-ink-soft text-sm">{{ summary }}</p>
            </div>

            <div
                class="bg-page flex rounded-lg p-0.5"
                role="group"
                :aria-label="$t('home.activityChart.timeRange')"
            >
                <button
                    v-for="option in ranges"
                    :key="option.label"
                    type="button"
                    class="cursor-pointer rounded-md border-none px-2.5 py-1 text-xs font-medium transition-colors"
                    :class="
                        range === option.days
                            ? 'bg-primary text-white'
                            : 'text-ink-soft hover:text-ink bg-transparent'
                    "
                    :aria-pressed="range === option.days"
                    @click="range = option.days"
                >
                    {{ option.label }}
                </button>
            </div>
        </header>

        <div class="flex gap-2">
            <!-- Only the top tick is labelled: the baseline is zero by definition. -->
            <div class="text-ink-faint relative h-40 w-6 shrink-0 text-end text-xs tabular-nums">
                <span class="absolute top-0 right-0 -translate-y-1/2">{{ scaleMax }}</span>
                <span class="absolute right-0 bottom-0 translate-y-1/2">0</span>
            </div>

            <div class="relative min-w-0 flex-1">
                <div class="activity-grid absolute inset-x-0 top-0" aria-hidden="true"></div>
                <div class="activity-grid absolute inset-x-0 top-1/2" aria-hidden="true"></div>

                <div
                    class="activity-plot relative flex h-40 items-end"
                    @mouseleave="hovered = null"
                >
                    <div
                        v-for="(bucket, index) in buckets"
                        :key="bucket.start.getTime()"
                        class="flex h-full min-w-0 flex-1 cursor-default items-end justify-center px-px focus-visible:-outline-offset-2"
                        tabindex="0"
                        :aria-label="
                            $t('home.activityChart.barLabel', {
                                label: bucketLabel(bucket),
                                count: bucket.count,
                            })
                        "
                        @mouseenter="hovered = index"
                        @focus="hovered = index"
                        @blur="hovered = null"
                    >
                        <div
                            v-if="bucket.count > 0"
                            class="activity-bar w-full max-w-6"
                            :class="{ 'activity-bar--hover': hovered === index }"
                            :style="{ height: `${(bucket.count / scaleMax) * 100}%` }"
                        ></div>
                    </div>

                    <div
                        v-if="hoveredBucket"
                        class="bg-paper shadow-card pointer-events-none absolute bottom-full z-10 mb-1 -translate-x-1/2 rounded-md px-2 py-1 text-xs whitespace-nowrap"
                        :style="{ left: `${((hovered! + 0.5) / buckets.length) * 100}%` }"
                    >
                        <span class="font-semibold">{{ hoveredBucket.count }}</span>
                        <span class="text-ink-soft"> · {{ bucketLabel(hoveredBucket) }}</span>
                    </div>
                </div>

                <div class="activity-baseline" aria-hidden="true"></div>

                <div class="text-ink-faint mt-1 flex justify-between text-xs">
                    <span>{{ bucketLabel(buckets[0]!) }}</span>
                    <span>{{ bucketLabel(buckets[buckets.length - 1]!) }}</span>
                </div>
            </div>
        </div>
    </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import { dateFormatter, formatNumber, t } from '../../i18n'
import { activityBuckets, type ActivityBucket } from '../../shared/applicationStats'

const props = defineProps<{ dates: Date[]; now: Date }>()

const ranges = computed(() => [
    ...([5, 10, 30] as const).map((days) => ({
        label: t('home.activityChart.rangeDays', { days }),
        days,
    })),
    { label: t('home.activityChart.rangeAll'), days: null },
])

// A month by default: the week board above already shows the last few days.
const range = ref<number | null>(30)
const hovered = ref<number | null>(null)

const buckets = computed(() => activityBuckets(props.dates, range.value, props.now))
const hoveredBucket = computed(() =>
    hovered.value === null ? null : (buckets.value[hovered.value] ?? null),
)

const total = computed(() => buckets.value.reduce((sum, b) => sum + b.count, 0))

/** Rounded up to an even number so the midline gridline sits on a whole count. */
const scaleMax = computed(() => {
    const max = Math.max(...buckets.value.map((b) => b.count), 1)
    return max <= 1 ? 2 : Math.ceil(max / 2) * 2
})

const summary = computed(() => {
    const count = formatNumber(total.value)
    if (range.value === null) return t('home.activityChart.summaryAll', { count }, total.value)
    const perDay = formatNumber(total.value / range.value, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
    })
    return t(
        'home.activityChart.summaryRange',
        { count, days: formatNumber(range.value), perDay },
        total.value,
    )
})

function bucketLabel(bucket: ActivityBucket): string {
    const day = dateFormatter({ month: 'short', day: 'numeric' }).format(bucket.start)
    if (bucket.days === 1) return day
    return t('home.activityChart.weekOf', { date: day })
}
</script>

<style scoped>
.activity-grid,
.activity-baseline {
    height: 1px;
    background: var(--color-line);
}

.activity-grid {
    opacity: 0.5;
}

.activity-bar {
    background: var(--color-brand-500);
    border-radius: 4px 4px 0 0;
    transition:
        height 0.3s ease,
        background-color 0.15s;
}

.activity-bar--hover {
    background: var(--color-brand-600);
}
</style>
