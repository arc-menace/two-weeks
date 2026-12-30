<template>
    <span class="flex min-w-0 items-center gap-x-2 gap-y-1" :class="{ 'flex-wrap': wrap }">
        <!-- Tinted with the status's own color, text left as ink so amber stays readable. -->
        <span
            class="flex min-w-0 items-center gap-1.5 rounded-md px-2 py-0.5 font-medium"
            :style="{
                background: `color-mix(in srgb, ${statusColor} 16%, transparent)`,
            }"
        >
            <component
                :is="statusIcon"
                v-if="statusIcon"
                class="h-3.5 w-3.5 shrink-0"
                :style="{ color: statusColor }"
                aria-hidden="true"
            />
            <span
                v-else
                class="h-2 w-2 shrink-0 rounded-full"
                :style="{ background: statusColor }"
                aria-hidden="true"
            ></span>
            <span class="truncate">{{ inPlay.status.status }}</span>
        </span>
        <span v-if="since" class="in-play-since text-ink-soft shrink-0">{{ since }}</span>
    </span>
    <span v-if="inPlay.next" class="flex min-w-0 items-center gap-1.5">
        <IconCalendar class="text-ink-faint h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span class="truncate">
            {{ inPlay.next.title ?? inPlay.next.status }} · {{ nextWhen }}
        </span>
    </span>
</template>

<script setup lang="ts">
// Where an application in play stands and its next dated step: two lines in a card, two columns in a row.
import { computed } from 'vue'

import IconCalendar from '../../assets/icons/calendar.svg?component'
import { iconComponent } from '../../composables/icons'
import { useInPlayLabels } from '../../composables/inPlayLabels'
import { statusShade } from '../../composables/statusColor'
import { DEFAULT_STATUS_COLOR } from '../../shared/applicationStatus'
import type { InPlay } from '../../shared/companyList'

const props = defineProps<{
    inPlay: InPlay
    now: Date
    /** The age goes under a status it doesn't fit beside, rather than cutting its name short. */
    wrap?: boolean
}>()

const { since, nextWhen } = useInPlayLabels(props)

const statusIcon = computed(() => iconComponent(props.inPlay.status.icon))
const statusColor = computed(() => statusShade(props.inPlay.status.color ?? DEFAULT_STATUS_COLOR))
</script>
