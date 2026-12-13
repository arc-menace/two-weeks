<template>
    <section
        class="bg-card rounded-card shadow-card flex flex-col gap-3 p-4"
        aria-labelledby="other-activities-title"
    >
        <div class="flex items-center justify-between gap-2">
            <h2 id="other-activities-title" class="text-base font-semibold">
                {{ $t('home.otherActivities.heading') }}
            </h2>
            <AppButton
                variant="text"
                size="small"
                icon
                density="comfortable"
                :aria-label="$t('home.otherActivities.log')"
                :title="$t('home.otherActivities.log')"
                @click="dialog?.open()"
            >
                <IconPlus class="h-3.5 w-3.5" aria-hidden="true" />
            </AppButton>
        </div>

        <ul v-if="activities.length" class="m-0 flex list-none flex-col gap-1 p-0">
            <li v-for="activity in shown" :key="activity.id">
                <button
                    type="button"
                    class="activity-row flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-lg border-none bg-transparent p-2 text-start transition-colors"
                    @click="dialog?.open(activity)"
                >
                    <span class="text-ink-soft w-24 shrink-0 text-xs tabular-nums">
                        {{ formatDay(activity.eventDate) }}
                    </span>
                    <span class="min-w-0 flex-1">
                        <span class="block truncate text-sm font-semibold">
                            {{ activity.name }}
                        </span>
                        <span class="text-ink-soft block truncate text-xs">
                            {{ JOB_SEARCH_ACTIVITY_WORDS[activity.kind].label }}
                        </span>
                    </span>
                </button>
            </li>
        </ul>
        <p v-else class="text-ink-soft text-sm">
            {{ $t('home.otherActivities.empty') }}
        </p>

        <button
            v-if="activities.length > MAX_SHOWN"
            type="button"
            class="text-ink-faint hover:text-brand-600 cursor-pointer self-start border-none bg-transparent px-2 text-xs underline-offset-2 hover:underline"
            @click="showAll = !showAll"
        >
            {{
                showAll
                    ? $t('home.otherActivities.showFewer')
                    : $t('home.otherActivities.showAll', { count: formatNumber(activities.length) })
            }}
        </button>

        <JobSearchActivityDialog ref="dialog" :job-search-id="jobSearchId" :now="now" />
    </section>
</template>

<script setup lang="ts">
// Report only (sc-499): the week board, goal and stats are about applications.
import { computed, ref, useTemplateRef } from 'vue'
import JobSearchActivityDialog from './JobSearchActivityDialog.vue'
import IconPlus from '../../assets/icons/plus.svg?component'
import { formatDate, formatNumber } from '../../i18n'
import type { JobSearchActivity } from '../../models'
import { JOB_SEARCH_ACTIVITY_WORDS } from '../../shared/jobSearchActivity'
import AppButton from '../ui/AppButton.vue'

// A glance at the latest; the rest are a click away.
const MAX_SHOWN = 5

const props = defineProps<{
    jobSearchId: string
    /** The search's activities, newest first. */
    activities: JobSearchActivity[]
    now: Date
}>()

const dialog = useTemplateRef<InstanceType<typeof JobSearchActivityDialog>>('dialog')
const showAll = ref(false)

const shown = computed(() =>
    showAll.value ? props.activities : props.activities.slice(0, MAX_SHOWN),
)

const formatDay = (date: Date) =>
    formatDate(date, { weekday: 'short', month: 'short', day: 'numeric' })
</script>

<style scoped>
.activity-row:hover,
.activity-row:focus-visible {
    background: var(--color-page);
}

/* Inset: the rows sit flush in a card that clips anything outside them. */
.activity-row:focus-visible {
    outline-offset: -2px;
}
</style>
