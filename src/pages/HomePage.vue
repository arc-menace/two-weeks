<template>
    <!-- The outer gap insets the scrollbar from the window edge. -->
    <div class="h-full min-h-0 w-full pe-page-gap pb-page-gap" data-tour="home-page">
        <div class="h-full overflow-y-auto ps-page-gap pe-bar-gap">
            <!-- Not the scroll box itself: as flex items of a fixed-height box the sections shrink.
                 The top inset lives inside the scroll box so the first card lines up with the sidebar
                 while its shadow still has room above it. -->
            <div class="flex flex-col gap-4 pt-page-top pb-2">
                <h1 class="sr-only">{{ $t('pages.home.heading') }}</h1>

                <GoalBand
                    v-if="goal.goal.value"
                    :count="goal.count.value"
                    :goal="goal.goal.value"
                    :period="goal.period.value"
                />

                <WeekBoard
                    :days="board"
                    :auto-complete="userStore.autoCompleteStatuses"
                    :now="now"
                    @add="add"
                />

                <!-- The cards show only when there are some; "After this week" stays for its export button. -->
                <div class="grid items-start gap-4 lg:grid-cols-3">
                    <WaitingOnYou
                        v-if="waitingCount"
                        class="lg:col-span-2"
                        :items="attention"
                        :now="now"
                    />
                    <UpcomingEvents
                        :class="waitingCount ? '' : 'lg:col-span-3'"
                        :events="later"
                        :now="now"
                        :trackers="trackers"
                        :auto-complete="userStore.autoCompleteStatuses"
                    />
                </div>

                <OtherActivities
                    v-if="jobSearchId"
                    :job-search-id="jobSearchId"
                    :activities="logged"
                    :now="now"
                />

                <section class="flex flex-col gap-2">
                    <div class="flex flex-wrap items-baseline gap-x-3 px-1">
                        <h2 class="text-base font-semibold">{{ $t('pages.home.thisSearch') }}</h2>
                        <p class="text-ink-soft text-xs">{{ totalsText }}</p>
                        <p v-if="reportSaved" class="text-ink-soft ms-auto text-xs">
                            {{ reportSaved }}
                        </p>
                        <AppButton
                            v-if="jobSearchId && (trackers.length || logged.length)"
                            :class="reportSaved ? '' : 'ms-auto'"
                            variant="tonal"
                            size="small"
                            @click="openReport"
                        >
                            <template #prepend>
                                <IconFileLines class="h-3.5 w-3.5" aria-hidden="true" />
                            </template>
                            {{ $t('pages.home.workSearchReport') }}
                        </AppButton>
                    </div>

                    <div v-if="totals.applied >= MIN_APPLIED" class="grid gap-4 lg:grid-cols-3">
                        <ActivityChart class="lg:col-span-2" :dates="dates" :now="now" />
                        <ResponseRate :stats="responses" />
                        <PaySpreadChart
                            :spread="pay"
                            :target="userStore.user?.targetAnnualPay ?? null"
                        />
                        <SkillsCloud
                            class="lg:col-span-2"
                            :skills="skills.skills"
                            :applications="skills.applications"
                        />
                    </div>
                    <p v-else class="bg-surface/60 rounded-card text-ink-soft p-4 text-sm">
                        {{ $t('pages.home.statsEmpty', { count: MIN_APPLIED }, MIN_APPLIED) }}
                    </p>
                </section>

                <WorkSearchReportDialog
                    v-if="jobSearchId"
                    ref="report"
                    :job-search-id="jobSearchId"
                    :trackers="trackers"
                    :logged="logged"
                    :auto-complete="userStore.autoCompleteStatuses"
                    :now="now"
                    @saved="onReportSaved"
                />
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'

import ActivityChart from '../components/home/ActivityChart.vue'
import GoalBand from '../components/home/GoalBand.vue'
import OtherActivities from '../components/home/OtherActivities.vue'
import PaySpreadChart from '../components/home/PaySpreadChart.vue'
import ResponseRate from '../components/home/ResponseRate.vue'
import SkillsCloud from '../components/home/SkillsCloud.vue'
import UpcomingEvents from '../components/home/UpcomingEvents.vue'
import WaitingOnYou from '../components/home/WaitingOnYou.vue'
import WeekBoard from '../components/home/WeekBoard.vue'
import WorkSearchReportDialog from '../components/home/WorkSearchReportDialog.vue'
import IconFileLines from '../assets/icons/file-lines.svg?component'
import { useGoalProgress } from '../composables/goal'
import { useNeedsAttention } from '../composables/needsAttention'
import { useNow } from '../composables/now'
import { formatNumber, t, type MessageKey } from '../i18n'
import {
    addDays,
    applicationTotals,
    appliedDates,
    paySpread,
    responseStats,
    skillCounts,
    startOfWeek,
    upcomingEvents,
    weekBoard,
} from '../shared/applicationStats'
import { attentionCount } from '../shared/needsAttention'
import { useApplicationStore } from '../store/applications'
import { useJobSearchStore } from '../store/jobSearches'
import { useJobSearchActivityStore } from '../store/jobSearchActivities'
import { useUserStore } from '../store/user'
import AppButton from '../components/ui/AppButton.vue'

// Below this the stats are four cards each asking for more data, so one line stands in for them.
const MIN_APPLIED = 5

// "After this week" is a glance ahead, not a calendar.
const MAX_LATER = 5

const userStore = useUserStore()
const applicationStore = useApplicationStore()
const router = useRouter()

// Ticks so "today" rolls over at midnight and a step whose time passes loses the board's tint.
const now = useNow()

const trackers = computed(() => applicationStore.activeApplicationTrackers)

const goal = useGoalProgress()
const board = computed(() => weekBoard(trackers.value, now.value))

const attention = useNeedsAttention()
const waitingCount = computed(() => attentionCount(attention.value))

// The board ends on Sunday, so the list starts the Monday after.
const later = computed(() =>
    upcomingEvents(
        trackers.value,
        userStore.autoCompleteStatuses,
        now.value,
        MAX_LATER,
        addDays(startOfWeek(now.value), 7),
    ),
)

const dates = computed(() => appliedDates(trackers.value, now.value))
const totals = computed(() => applicationTotals(trackers.value, now.value))
const responses = computed(() => responseStats(trackers.value, now.value))
const skills = computed(() => skillCounts(trackers.value))
const pay = computed(() =>
    paySpread(
        trackers.value,
        userStore.user?.currency ?? null,
        userStore.autoCompleteStatuses,
        now.value,
    ),
)

const totalsText = computed(() => {
    const { applied, interviews, offers, companies } = totals.value
    const count = (key: MessageKey, n: number) => t(key, { count: formatNumber(n) }, n)
    return [
        count('pages.home.totals.applied', applied),
        count('pages.home.totals.interviews', interviews),
        count('pages.home.totals.offers', offers),
        count('pages.home.totals.companies', companies),
    ].join(' · ')
})

// The work search report covers the search the page shows (sc-498).
const jobSearchStore = useJobSearchStore()
const jobSearchId = computed(() => jobSearchStore.activeJobSearchId)
const activityStore = useJobSearchActivityStore()
const logged = computed(() => activityStore.forSearch(jobSearchId.value))
const report = useTemplateRef<InstanceType<typeof WorkSearchReportDialog>>('report')
const reportSaved = ref<string | null>(null)

function openReport() {
    reportSaved.value = null
    report.value?.open()
}

function onReportSaved(count: number) {
    reportSaved.value = t('pages.home.reportSaved', { count: formatNumber(count) }, count)
}

// The note describes one report of these records; an edit or another search makes it stale.
watch([trackers, logged], () => {
    reportSaved.value = null
})

/** The Add dialog lives on Applications, which opens it on arrival. */
function add() {
    applicationStore.addRequested = true
    void router.push('/applications')
}
</script>
