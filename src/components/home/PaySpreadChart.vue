<template>
    <section class="bg-card rounded-card shadow-card flex flex-col gap-3 p-4">
        <div>
            <h2 class="text-base font-semibold">{{ $t('home.paySpreadChart.heading') }}</h2>
            <p class="text-ink-soft text-sm">{{ summary }}</p>
        </div>

        <div v-if="histogram && spread.values.length >= MIN_PAID">
            <div class="relative">
                <div class="relative flex h-28 items-end" @mouseleave="hovered = null">
                    <div
                        v-for="(bin, index) in histogram.bins"
                        :key="index"
                        class="flex h-full min-w-0 flex-1 cursor-default items-end justify-center px-px focus-visible:-outline-offset-2"
                        tabindex="0"
                        :aria-label="
                            $t('home.paySpreadChart.barLabel', {
                                label: binLabel(bin),
                                count: bin.count,
                            })
                        "
                        @mouseenter="hovered = index"
                        @focus="hovered = index"
                        @blur="hovered = null"
                    >
                        <div
                            v-if="bin.count > 0"
                            class="pay-bar w-full"
                            :class="{ 'pay-bar--hover': hovered === index }"
                            :style="{ height: `${(bin.count / tallest) * 100}%` }"
                        ></div>
                    </div>

                    <div
                        v-if="targetAt !== null"
                        class="pay-target pointer-events-none absolute inset-y-0"
                        :style="{ left: `${targetAt}%` }"
                        aria-hidden="true"
                    ></div>

                    <div
                        v-if="hoveredBin"
                        class="bg-paper shadow-card pointer-events-none absolute bottom-full z-10 mb-1 -translate-x-1/2 rounded-md px-2 py-1 text-xs whitespace-nowrap"
                        :style="{ left: `${((hovered! + 0.5) / histogram.bins.length) * 100}%` }"
                    >
                        <span class="font-semibold">{{ hoveredBin.count }}</span>
                        <span class="text-ink-soft"> · {{ binLabel(hoveredBin) }}</span>
                    </div>
                </div>
                <div class="pay-baseline" aria-hidden="true"></div>
            </div>

            <div class="text-ink-faint mt-1 flex justify-between text-xs">
                <span>{{ money(histogram.min) }}</span>
                <span>{{ money(histogram.max) }}</span>
            </div>
            <p v-if="target !== null" class="text-ink-soft mt-2 flex items-center gap-1.5 text-xs">
                <span class="pay-target-key" aria-hidden="true"></span>
                {{ $t('home.paySpreadChart.target', { amount: money(target) }) }}
            </p>
        </div>

        <p v-else-if="spread.values.length === 0" class="text-ink-soft text-sm">
            {{ $t('home.paySpreadChart.noPay') }}
        </p>
        <p v-else class="text-ink-soft text-sm">
            {{ $t('home.paySpreadChart.tooFew', { count: MIN_PAID }) }}
        </p>

        <p v-if="footnote" class="text-ink-faint text-xs">{{ footnote }}</p>
    </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import { median, payHistogram, type PayBin, type PaySpread } from '../../shared/applicationStats'
import { formatMoney } from '../../shared/compensation'
import { formatNumber, t } from '../../i18n'

const props = defineProps<{ spread: PaySpread; target: number | null }>()

const MIN_PAID = 3
const BINS = 10

const hovered = ref<number | null>(null)

const histogram = computed(() => payHistogram(props.spread.values, props.target, BINS))
const hoveredBin = computed(() =>
    hovered.value === null ? null : (histogram.value?.bins[hovered.value] ?? null),
)
const tallest = computed(() => Math.max(...(histogram.value?.bins.map((b) => b.count) ?? [1])))

const targetAt = computed(() => {
    const h = histogram.value
    if (props.target === null || !h) return null
    return h.max === h.min ? 50 : ((props.target - h.min) / (h.max - h.min)) * 100
})

function money(hundredths: number) {
    return formatMoney(hundredths, props.spread.currency, true)
}

function binLabel(bin: PayBin) {
    return t('home.paySpreadChart.binRange', { start: money(bin.start), end: money(bin.end) })
}

const summary = computed(() => {
    const { values } = props.spread
    const mid = median(values)
    return mid === null
        ? t('home.paySpreadChart.summaryEmpty')
        : t(
              'home.paySpreadChart.summary',
              { count: formatNumber(values.length), median: money(mid) },
              values.length,
          )
})

const footnote = computed(() => {
    const { missing, otherCurrency, currency } = props.spread
    const parts: string[] = []
    if (missing) parts.push(t('home.paySpreadChart.missing', { count: formatNumber(missing) }))
    if (otherCurrency) {
        const count = formatNumber(otherCurrency)
        parts.push(
            currency
                ? t('home.paySpreadChart.otherCurrencyShowing', { count, currency })
                : t('home.paySpreadChart.otherCurrency', { count }),
        )
    }
    return parts.join(' · ')
})
</script>

<style scoped>
.pay-baseline {
    height: 1px;
    background: var(--color-line);
}

.pay-bar {
    background: var(--color-brand-500);
    border-radius: 4px 4px 0 0;
    transition:
        height 0.3s ease,
        background-color 0.15s;
}

.pay-bar--hover {
    background: var(--color-brand-600);
}

.pay-target {
    width: 0;
    border-left: 2px dashed var(--color-ink-soft);
    transform: translateX(-1px);
}

.pay-target-key {
    width: 12px;
    border-top: 2px dashed var(--color-ink-soft);
}
</style>
