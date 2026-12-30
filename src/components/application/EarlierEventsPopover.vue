<template>
    <!-- Dismissing it is "just this one". -->
    <AnchoredPopover
        ref="popover"
        :anchor="anchor"
        role="dialog"
        :aria-label="$t('application.earlierEventsPopover.label')"
        class="w-80"
        @closed="emit('closed')"
    >
        <p class="text-sm">
            {{ $t('application.earlierEventsPopover.question', earlier.length) }}
        </p>
        <ul class="text-ink-soft m-0 mt-2 flex list-none flex-col gap-1 p-0 text-sm">
            <li
                v-for="status in earlier.slice(0, SHOWN)"
                :key="status.id"
                class="flex items-center gap-2"
            >
                <TimelineMarker
                    :icon="status.icon"
                    :color="status.color"
                    :complete="false"
                    class="[--tw-marker-size:1.25rem]"
                />
                <span class="min-w-0 flex-1 truncate">
                    {{ status.title ?? status.status }}
                </span>
                <span v-if="status.eventDate" class="text-ink-faint text-xs">
                    {{ formatEventDate(status.eventDate, now) }}
                </span>
            </li>
            <li v-if="earlier.length > SHOWN" class="text-ink-faint text-xs">
                {{
                    $t('application.earlierEventsPopover.andMore', {
                        count: earlier.length - SHOWN,
                    })
                }}
            </li>
        </ul>
        <div class="mt-3 flex justify-end gap-2">
            <AppButton variant="text" size="small" :disabled="busy" @click="hide">
                {{ $t('application.earlierEventsPopover.justThisOne') }}
            </AppButton>
            <AppButton
                variant="flat"
                color="primary"
                size="small"
                :loading="busy"
                @click="emit('mark')"
            >
                {{ $t('application.earlierEventsPopover.mark', earlier.length) }}
            </AppButton>
        </div>
    </AnchoredPopover>
</template>

<script setup lang="ts">
// After a step is marked as happened: offers to mark the earlier ones that aren't.
import { useTemplateRef } from 'vue'
import AnchoredPopover from '../ui/AnchoredPopover.vue'
import TimelineMarker from './TimelineMarker.vue'
import { formatEventDate } from '../../composables/eventDate'
import type { ApplicationTrackerStatus } from '../../models'
import AppButton from '../ui/AppButton.vue'

defineProps<{
    anchor: string
    earlier: ApplicationTrackerStatus[]
    now: Date
    busy: boolean
}>()

const emit = defineEmits<{ mark: []; closed: [] }>()

const SHOWN = 4

const popover = useTemplateRef<InstanceType<typeof AnchoredPopover>>('popover')

function show() {
    popover.value?.show()
}

function hide() {
    popover.value?.hide()
}

defineExpose({ show, hide })
</script>
