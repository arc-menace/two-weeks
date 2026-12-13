<template>
    <p
        v-if="totals.length"
        class="text-ink text-sm"
        :aria-label="$t('application.compensationTotals.estimatedPay')"
    >
        <template v-for="(total, index) in totals" :key="total.label">
            <span v-if="index" class="text-ink-faint"> · </span>
            <span class="text-ink-soft">{{ total.label }}</span>
            {{ total.value }}
        </template>
    </p>
</template>

<script setup lang="ts">
// A package's yearly estimate as one line. Under the compensation editor by
// default; the Add modal shows it in its footer instead.
import { computed } from 'vue'

import { compensationFromDraft, type CompensationDraft } from '../../drafts/compensationDraft'
import {
    annualOverride,
    estimateCompensation,
    formatMoneyRange,
    isValidCurrency,
    type MoneyRange,
} from '../../shared/compensation'
import { t } from '../../i18n'

const props = defineProps<{ draft: CompensationDraft }>()

const totals = computed(() => {
    const pkg = compensationFromDraft(props.draft)
    if (!pkg) return []
    const value = estimateCompensation(pkg)
    const override = annualOverride(pkg)
    const currency = pkg.currency && isValidCurrency(pkg.currency) ? pkg.currency : null
    const money = (range: MoneyRange) => formatMoneyRange(range, currency, true)
    const yearly = (range: MoneyRange) =>
        t('application.compensationTotals.perYear', { amount: money(range) })
    const same = (a: MoneyRange | null, b: MoneyRange | null) =>
        a?.min === b?.min && a?.max === b?.max
    const rows: { label: string; value: string }[] = []
    if (override) {
        rows.push({
            label: t('application.compensationTotals.yourEstimate'),
            value: yearly(override),
        })
    }
    if (value.expected) {
        const label = override
            ? t('application.compensationTotals.calculated')
            : t('application.compensationTotals.expected')
        rows.push({ label, value: yearly(value.expected) })
    }
    if (value.floor && !same(value.floor, value.expected)) {
        rows.push({
            label: t('application.compensationTotals.guaranteed'),
            value: yearly(value.floor),
        })
    }
    if (value.oneTime) {
        rows.push({
            label: t('application.compensationTotals.oneTime'),
            value: money(value.oneTime),
        })
    }
    if (value.benefits) {
        rows.push({
            label: t('application.compensationTotals.benefits'),
            value: yearly(value.benefits),
        })
    }
    return rows
})
</script>
