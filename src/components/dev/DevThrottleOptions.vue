<template>
    <div class="flex flex-col gap-3">
        <div v-for="row in rows" :key="row.key" class="flex flex-col gap-1.5">
            <ToggleSwitch
                :model-value="devThrottle[row.key].on"
                :label="row.label"
                label-side="start"
                class="justify-between"
                @update:model-value="(on: boolean) => void updateDevThrottle(row.key, { on })"
            >
                <span :class="detailed ? 'text-base font-semibold' : ''">{{ row.label }}</span>
                <span v-if="detailed" class="text-ink-soft mt-0.5 block text-sm">
                    {{ row.hint }}
                </span>
            </ToggleSwitch>
            <SelectField
                :id="`${idPrefix}-${row.key}`"
                :model-value="devThrottle[row.key].level"
                :aria-label="$t('dev.throttleOptions.amount', { label: row.label })"
                :class="detailed ? 'max-w-48' : ''"
                dense
                :options="
                    row.levels.map((level) => ({ value: level, label: $t(LEVEL_LABELS[level]) }))
                "
                @update:model-value="(level: string) => void updateDevThrottle(row.key, { level })"
            />
        </div>
        <p v-if="devThrottleError" role="alert" class="text-danger text-sm">
            {{ devThrottleError }}
        </p>
    </div>
</template>

<script setup lang="ts">
// The slow-machine switches, shared by the Dev page (detailed) and the dev tools panel.
import { onMounted } from 'vue'
import SelectField from '../ui/SelectField.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import {
    devThrottle,
    devThrottleError,
    loadDevThrottle,
    updateDevThrottle,
} from '../../composables/devThrottle'
import { t, type MessageKey } from '../../i18n'
import {
    CPU_LEVELS,
    DATA_LEVELS,
    NETWORK_LEVELS,
    type CpuLevel,
    type DataLevel,
    type DevThrottle,
    type NetworkLevel,
} from '../../shared/devThrottle'

defineProps<{
    /** Unique per mount, since the page and the panel can both be open. */
    idPrefix: string
    /** Bold titles with a line on what each does, for the Dev page. */
    detailed?: boolean
}>()

type Level = DataLevel | NetworkLevel | CpuLevel

// The levels are main's values; these are how they read.
const LEVEL_LABELS: Record<Level, MessageKey> = {
    '300 ms': 'dev.throttleOptions.levels.ms300',
    '1 s': 'dev.throttleOptions.levels.s1',
    '3 s': 'dev.throttleOptions.levels.s3',
    '2 s': 'dev.throttleOptions.levels.s2',
    '8 s': 'dev.throttleOptions.levels.s8',
    Flaky: 'dev.throttleOptions.levels.flaky',
    Offline: 'dev.throttleOptions.levels.offline',
    '4×': 'dev.throttleOptions.levels.x4',
    '6×': 'dev.throttleOptions.levels.x6',
    '20×': 'dev.throttleOptions.levels.x20',
}

const rows: { key: keyof DevThrottle; label: string; hint: string; levels: readonly Level[] }[] = [
    {
        key: 'data',
        label: t('dev.throttleOptions.data.label'),
        hint: t('dev.throttleOptions.data.hint'),
        levels: DATA_LEVELS,
    },
    {
        key: 'network',
        label: t('dev.throttleOptions.network.label'),
        hint: t('dev.throttleOptions.network.hint'),
        levels: NETWORK_LEVELS,
    },
    {
        key: 'cpu',
        label: t('dev.throttleOptions.cpu.label'),
        hint: t('dev.throttleOptions.cpu.hint'),
        levels: CPU_LEVELS,
    },
]

onMounted(() => void loadDevThrottle())
</script>
