<template>
    <section class="bg-card rounded-card shadow-card flex flex-col gap-3 p-4">
        <h2 class="text-base font-semibold">{{ $t('home.responseRate.heading') }}</h2>

        <div class="grid grid-cols-2 gap-4">
            <div class="min-w-0">
                <p class="text-2xl leading-tight font-semibold">{{ rate }}</p>
                <p class="text-ink-soft text-sm">{{ $t('home.responseRate.rate') }}</p>
                <p class="text-ink-faint mt-1 text-xs">
                    {{
                        $t('home.responseRate.gotReply', {
                            responded: formatNumber(stats.responded),
                            applied: formatNumber(stats.applied),
                        })
                    }}
                </p>
            </div>
            <div class="min-w-0">
                <template v-if="stats.medianDays !== null">
                    <p class="text-2xl leading-tight font-semibold">{{ days }}</p>
                    <p class="text-ink-soft text-sm">{{ $t('home.responseRate.median') }}</p>
                    <p class="text-ink-faint mt-1 text-xs">
                        {{
                            $t(
                                'home.responseRate.across',
                                { count: formatNumber(stats.responded) },
                                stats.responded,
                            )
                        }}
                    </p>
                </template>
                <p v-else class="text-ink-soft text-sm">{{ $t('home.responseRate.noReplies') }}</p>
            </div>
        </div>
    </section>
</template>

<script setup lang="ts">
// A reply is an interview, offer or rejection step; see responseStats. Home shows this only
// once enough applications are out for a rate to mean something.
import { computed } from 'vue'

import { formatNumber, t } from '../../i18n'
import type { ResponseStats } from '../../shared/applicationStats'

const props = defineProps<{ stats: ResponseStats }>()

const rate = computed(() =>
    formatNumber(props.stats.responded / props.stats.applied, {
        style: 'percent',
        maximumFractionDigits: 0,
    }),
)

const days = computed(() => {
    const value = Math.round(props.stats.medianDays ?? 0)
    return t('home.responseRate.days', { count: formatNumber(value) }, value)
})
</script>
