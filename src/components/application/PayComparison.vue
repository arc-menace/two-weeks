<template>
    <section v-if="shown" :aria-label="$t('application.payComparison.label')">
        <h3 class="text-ink-soft text-sm font-medium">
            {{ $t('application.payComparison.heading') }}
        </h3>
        <div class="mt-2 overflow-x-auto">
            <table class="tw-compare text-sm">
                <thead>
                    <tr>
                        <td></td>
                        <th v-for="stage in columns" :key="stage.key" scope="col">
                            <span class="block truncate font-medium" :title="stage.label">
                                {{ stage.label }}
                            </span>
                            <span class="text-ink-faint block text-xs font-normal">
                                {{ stage.detail }}
                            </span>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <th scope="row">{{ $t('application.payComparison.base') }}</th>
                        <td v-for="stage in columns" :key="stage.key">{{ stage.base ?? '—' }}</td>
                    </tr>
                    <tr>
                        <th scope="row">{{ $t('application.payComparison.yearly') }}</th>
                        <td v-for="stage in columns" :key="stage.key">
                            {{ stage.yearly ?? '—' }}
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
    </section>
</template>

<script setup lang="ts">
// The application's pay side by side: listed, then each event's package in
// timeline order. Shown once an event carries pay.
import { computed } from 'vue'

import { formatEventDate } from '../../composables/eventDate'
import {
    payHeadline,
    payHistory,
    summaryCompensation,
    yearlyLine,
    type PayStage,
} from '../../shared/compensation'
import { useUserStore } from '../../store/user'
import type { ApplicationTracker } from '../../models'
import { t } from '../../i18n'

const props = defineProps<{ tracker: ApplicationTracker; now: Date }>()

const userStore = useUserStore()

const history = computed(() => payHistory(props.tracker))
const shown = computed(() => history.value.some((s) => s.source !== 'listing'))

function detail(stage: PayStage, onCard: boolean) {
    const parts = [
        stage.source === 'counter' ? t('application.payComparison.yourCounter') : null,
        stage.source === 'listing' ? t('application.payComparison.listing') : null,
        stage.eventDate ? formatEventDate(stage.eventDate, props.now) : null,
        onCard ? t('application.payComparison.onCard') : null,
    ]
    return parts.filter(Boolean).join(' · ') || ' '
}

const columns = computed(() => {
    const summary = summaryCompensation(props.tracker, userStore.autoCompleteStatuses, props.now)
    return history.value.map((stage) => ({
        key: stage.id ?? 'listing',
        label: stage.label,
        detail: detail(stage, summary?.compensation.id === stage.compensation.id),
        base: payHeadline(stage.compensation).base,
        yearly: yearlyLine(stage.compensation),
    }))
})
</script>

<style scoped>
.tw-compare {
    border-collapse: collapse;
}

.tw-compare th,
.tw-compare td {
    padding: 0.375rem 0.75rem;
    text-align: start;
    white-space: nowrap;
    border-bottom: 1px solid var(--color-line);
}

.tw-compare thead th {
    max-width: 10rem;
    vertical-align: bottom;
}

.tw-compare tbody th {
    color: var(--color-ink-soft);
    font-weight: 400;
    padding-inline-start: 0;
}

.tw-compare tbody tr:last-child > * {
    border-bottom: 0;
}
</style>
