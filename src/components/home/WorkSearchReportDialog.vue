<template>
    <!-- Native <dialog> like ExportEventsDialog: focus trap, inert backdrop and Escape come with showModal(). -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto w-[min(28rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        aria-labelledby="work-search-report-title"
    >
        <form class="flex flex-col gap-4 p-5" @submit.prevent="save">
            <h2 id="work-search-report-title" class="text-lg font-semibold">
                {{ $t('home.workSearchReportDialog.title') }}
            </h2>

            <p class="text-ink-soft text-sm">
                {{ $t('home.workSearchReportDialog.description') }}
            </p>

            <div class="flex flex-wrap gap-3">
                <TextField
                    id="work-search-report-from"
                    v-model="from"
                    type="date"
                    :label="$t('home.workSearchReportDialog.from')"
                    input-class="w-[9.5rem]"
                />
                <TextField
                    id="work-search-report-to"
                    v-model="to"
                    type="date"
                    :label="$t('home.workSearchReportDialog.to')"
                    input-class="w-[9.5rem]"
                />
            </div>

            <!-- Scrolls, since two years is over a hundred weeks. -->
            <ul
                v-if="activity"
                class="m-0 flex max-h-40 list-none flex-col gap-1 overflow-y-auto p-0 text-sm"
                :aria-label="$t('home.workSearchReportDialog.byWeek')"
            >
                <li
                    v-for="week in activity.weeks"
                    :key="week.start.getTime()"
                    class="flex justify-between gap-3"
                >
                    <span>{{ weekLabel(week) }}</span>
                    <span :class="weekTotal(week) ? '' : 'text-ink-soft'">
                        {{ activityCount(weekTotal(week)) }}
                    </span>
                </li>
            </ul>

            <p class="text-sm" :class="problem || error ? 'text-danger' : 'text-ink-soft'">
                {{ error ?? problem ?? totalText }}
            </p>
            <p v-if="undatedText" class="text-ink-soft -mt-2 text-sm">{{ undatedText }}</p>
            <p class="text-ink-soft text-xs">
                {{ $t('home.workSearchReportDialog.weeksNote') }}
            </p>

            <div class="flex justify-end gap-2">
                <AppButton variant="text" size="small" @click="close">
                    {{ $t('common.cancel') }}
                </AppButton>
                <AppButton
                    type="submit"
                    color="primary"
                    size="small"
                    :loading="busy"
                    :disabled="!activity?.total"
                >
                    {{ $t('home.workSearchReportDialog.savePdf') }}
                </AppButton>
            </div>
        </form>
    </dialog>
</template>

<script setup lang="ts">
// The work search report's dialog (sc-498): it picks the dates and shows what they hold; main builds the PDF from the database.
import { computed, ref, useTemplateRef, watch } from 'vue'

import TextField from '../ui/TextField.vue'
import { ipcErrorMessage } from '../../composables/ipcError'
import { dateFormatter, formatNumber, t, tm } from '../../i18n'
import { parseDateInput } from '../../drafts/onboardingDraft'
import { toDateInputValue } from '../../drafts/statusDraft'
import type { ApplicationTracker, JobSearchActivity } from '../../models'
import {
    activityCount,
    activityTotal,
    lastBenefitWeek,
    NO_ACTIVITIES,
    workSearchActivity,
    weekTotal,
    workSearchRangeProblem,
    type WorkSearchRange,
    type WorkSearchWeek,
} from '../../shared/workSearchReport'
import AppButton from '../ui/AppButton.vue'

const props = defineProps<{
    /** The search the report covers, and its applications. */
    jobSearchId: string
    trackers: ApplicationTracker[]
    /** Its activities that belong to no application (sc-499). */
    logged: JobSearchActivity[]
    autoComplete: boolean
    now: Date
}>()

const emit = defineEmits<{ saved: [count: number] }>()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const from = ref('')
const to = ref('')
const busy = ref(false)
const error = ref<string | null>(null)

// A failed save's message is about the old dates; new ones get their own count or problem.
watch([from, to], () => {
    error.value = null
})

const picked = computed<WorkSearchRange | null>(() => {
    const start = parseDateInput(from.value)
    const end = parseDateInput(to.value)
    return start && end ? { from: start, to: end } : null
})

const problem = computed(() => {
    if (!picked.value) return t('home.workSearchReportDialog.pickBothDates')
    const found = workSearchRangeProblem(picked.value)
    return found && tm(found)
})

const activity = computed(() =>
    picked.value && !problem.value
        ? workSearchActivity(
              props.trackers,
              props.logged,
              picked.value,
              props.autoComplete,
              props.now,
          )
        : null,
)

const totalText = computed(() =>
    activity.value?.total ? activityTotal(activity.value) : tm(NO_ACTIVITIES),
)

const undatedText = computed(() => {
    const n = activity.value?.undated ?? 0
    if (!n) return null
    return t('home.workSearchReportDialog.undated', { count: formatNumber(n) }, n)
})

/** The days of the week the range covers, so a range starting midweek doesn't read as a whole week. */
function weekLabel(week: WorkSearchWeek) {
    const day = dateFormatter({ month: 'short', day: 'numeric' })
    return t('home.workSearchReportDialog.weekRange', {
        from: day.format(week.from),
        to: day.format(week.to),
    })
}

/** Every open starts on the week just ended, the one a claim certifies. */
function open() {
    error.value = null
    const week = lastBenefitWeek(props.now)
    from.value = toDateInputValue(week.from)
    to.value = toDateInputValue(week.to)
    dialog.value?.showModal()
}

function close() {
    dialog.value?.close()
}

async function save() {
    if (!picked.value || !activity.value?.total || busy.value) return
    busy.value = true
    error.value = null
    try {
        const count = await window.api.saveWorkSearchReport(props.jobSearchId, picked.value)
        if (count === null) return
        close()
        emit('saved', count)
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        busy.value = false
    }
}

defineExpose({ open })
</script>
