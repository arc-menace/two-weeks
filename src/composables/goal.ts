// The application goal's progress and wording, read by both Home's band and the sidebar, so the
// two can never disagree.
import { computed } from 'vue'

import type { GoalPeriod } from '../models'
import { appliedDates, countSince, goalDaysLeft, goalPeriodStart } from '../shared/applicationStats'
import { useApplicationStore } from '../store/applications'
import { useUserStore } from '../store/user'
import { useNow } from './now'
import { t } from '../i18n'
import { labelMap } from '../shared/labels'

export const GOAL_PERIOD_LABELS = labelMap<GoalPeriod>({
    day: 'composables.goal.period.day',
    week: 'composables.goal.period.week',
    month: 'composables.goal.period.month',
})

/** "6 of 10 applications this week", for a tooltip or a screen reader. */
export function goalSummary(count: number, goal: number, period: GoalPeriod): string {
    return t(`composables.goal.summary.${period}`, { count, goal })
}

/** "4 to go", or "Goal met!" at or over the goal. */
export function goalRemaining(count: number, goal: number): string {
    return count >= goal
        ? t('composables.goal.met')
        : t('composables.goal.remaining', { count: goal - count })
}

/** The share of the goal sent, from 0 to 1. */
export function goalProgress(count: number, goal: number): number {
    return Math.min(count / goal, 1)
}

export function useGoalProgress() {
    const userStore = useUserStore()
    const applicationStore = useApplicationStore()
    const now = useNow()

    const goal = computed(() => userStore.user?.applicationGoalCount ?? null)
    const period = computed(() => userStore.user?.applicationGoalPeriod ?? 'day')
    const count = computed(() =>
        countSince(
            appliedDates(applicationStore.activeApplicationTrackers, now.value),
            goalPeriodStart(period.value, now.value),
        ),
    )
    const daysLeft = computed(() => goalDaysLeft(period.value, now.value))
    return { goal, period, count, daysLeft }
}
