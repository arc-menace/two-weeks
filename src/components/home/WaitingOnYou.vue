<template>
    <section class="flex flex-col gap-2">
        <h2 class="px-1 text-base font-semibold">{{ $t('home.waitingOnYou.heading') }}</h2>

        <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-2 p-0">
            <li
                v-for="card in shown"
                :key="card.key"
                class="waiting-card bg-card rounded-card shadow-card flex min-w-0 flex-col"
            >
                <button
                    type="button"
                    class="waiting-open rounded-card flex min-w-0 flex-1 cursor-pointer flex-col gap-1 border-none bg-transparent p-3 pb-2 text-start"
                    @click="open(card.tracker.id)"
                >
                    <span class="flex items-center gap-2 text-sm font-semibold">
                        <component
                            :is="card.icon"
                            class="h-4 w-4 shrink-0"
                            :style="{ color: statusShade(card.color) }"
                            aria-hidden="true"
                        />
                        <span class="truncate">{{ card.title }}</span>
                    </span>
                    <span class="text-ink-soft truncate text-xs">{{ card.subtitle }}</span>
                </button>
                <div class="flex min-h-7 items-center gap-1.5 px-3 pb-3">
                    <span class="text-ink-faint me-auto text-xs">{{ card.meta }}</span>
                    <template v-if="card.step">
                        <button
                            type="button"
                            class="waiting-answer waiting-answer--primary"
                            :aria-label="$t('home.waitingOnYou.yesLabel', { step: card.subtitle })"
                            @click="answer(card.tracker.id, card.step, true)"
                        >
                            {{ $t('common.yes') }}
                        </button>
                        <button
                            type="button"
                            class="waiting-answer"
                            :aria-label="$t('home.waitingOnYou.noLabel', { step: card.subtitle })"
                            @click="answer(card.tracker.id, card.step, false)"
                        >
                            {{ $t('common.no') }}
                        </button>
                    </template>
                    <button
                        v-else-if="card.chased"
                        type="button"
                        class="waiting-answer waiting-answer--primary"
                        :aria-label="
                            $t('home.waitingOnYou.followedUpLabel', { step: card.subtitle })
                        "
                        :disabled="saving.has(card.tracker.id)"
                        @click="followedUp(card.tracker.id, card.chased)"
                    >
                        {{ $t('home.waitingOnYou.followedUp') }}
                    </button>
                </div>
            </li>
        </ul>

        <button
            v-if="cards.length > shown.length"
            type="button"
            class="self-start text-ink-faint hover:text-brand-600 cursor-pointer border-none bg-transparent px-1 text-start text-xs underline-offset-2 hover:underline"
            @click="showAll = true"
        >
            {{
                $t('home.waitingOnYou.more', {
                    count: formatNumber(cards.length - shown.length),
                })
            }}
        </button>
        <p v-if="error" class="text-danger px-1 text-xs" role="alert">{{ error }}</p>
    </section>
</template>

<script setup lang="ts">
import { computed, ref, type Component } from 'vue'

import IconCircleQuestion from '../../assets/icons/circle-question.svg?component'
import IconHandshake from '../../assets/icons/handshake.svg?component'
import IconReply from '../../assets/icons/reply.svg?component'
import { formatEventDate } from '../../composables/eventDate'
import { ipcErrorMessage } from '../../composables/ipcError'
import { formatNumber, t } from '../../i18n'
import { applicationLabel as label, useOpenApplication } from '../../composables/homeRows'
import { iconComponent } from '../../composables/icons'
import type { ApplicationTracker, ApplicationTrackerStatus } from '../../models'
import { startOfDay } from '../../shared/applicationStats'
import { statusShade } from '../../composables/statusColor'
import { DEFAULT_STATUS_COLOR, FOLLOWED_UP_STATUS } from '../../shared/applicationStatus'
import type { AttentionGroups } from '../../shared/needsAttention'
import { useApplicationStore } from '../../store/applications'
import { useSettingsStore } from '../../store/settings'

const props = defineProps<{ items: AttentionGroups; now: Date }>()

// Two rows at full width: enough to act on without pushing the stats off the screen.
const MAX_CARDS = 8

const applicationStore = useApplicationStore()
const settingsStore = useSettingsStore()
const open = useOpenApplication()
const error = ref<string | null>(null)
/** Set by "and N more": the cap is for a first glance, not a limit. */
const showAll = ref(false)
/** Trackers with a "Followed up" in flight, so a double click can't log two steps. */
const saving = ref(new Set<string>())

type Card = {
    key: string
    tracker: ApplicationTracker
    title: string
    subtitle: string
    meta: string
    icon: Component
    color: string
    /** Set on a "Did this happen?" card: the step Yes and No answer for. */
    step: ApplicationTrackerStatus | null
    /** Set on a "Follow up" card: the interview step "Followed up" chases. */
    chased: ApplicationTrackerStatus | null
}

// Offers first, then the one-click answers: follow-ups can be many and would bury both.
const cards = computed<Card[]>(() => [
    ...props.items.offers.map(({ tracker, status, since }) => ({
        key: `offer-${status.id}`,
        tracker,
        title: t('home.waitingOnYou.offerTitle'),
        subtitle: label(tracker),
        meta: t('home.waitingOnYou.since', { date: formatEventDate(since, props.now) }),
        // The user's own look for an offer step, so it reads the same as on the board.
        icon: iconComponent(status.icon) ?? IconHandshake,
        color: status.color ?? DEFAULT_STATUS_COLOR,
        step: null,
        chased: null,
    })),
    ...props.items.pastSteps.map(({ tracker, status }) => ({
        key: `step-${status.id}`,
        tracker,
        title: t('home.waitingOnYou.pastStepTitle'),
        subtitle: `${status.status} · ${label(tracker)}`,
        meta: formatEventDate(status.eventDate!, props.now),
        icon: IconCircleQuestion,
        color: 'var(--color-warning)',
        step: status,
        chased: null,
    })),
    ...props.items.quiet.map(({ tracker, days, chased }) => ({
        key: `quiet-${tracker.id}`,
        tracker,
        title: t('home.waitingOnYou.quietTitle'),
        subtitle: label(tracker),
        meta: t('home.waitingOnYou.noResponse', { count: formatNumber(days) }, days),
        icon: IconReply,
        color: 'var(--color-ink-soft)',
        step: null,
        chased,
    })),
])

const shown = computed(() => (showAll.value ? cards.value : cards.value.slice(0, MAX_CARDS)))

/** Either answer is explicit, so the card goes away; No is not the same as leaving it unmarked. */
async function answer(trackerId: string, step: ApplicationTrackerStatus, completed: boolean) {
    error.value = null
    try {
        await applicationStore.updateApplicationTrackerStatus(trackerId, { ...step, completed })
    } catch (err) {
        error.value = ipcErrorMessage(err)
    }
}

/** A logged step, not a dismiss flag: it shows on the timeline and restarts the wait like any activity. */
async function followedUp(trackerId: string, chased: ApplicationTrackerStatus) {
    error.value = null
    saving.value.add(trackerId)
    // The user's own follow-up look first, as the ghost sweep does for ghosted.
    const preset =
        settingsStore.applicationStatusOptions.find(
            (o) => o.kind === FOLLOWED_UP_STATUS.kind && !o.objectDeleted,
        ) ?? FOLLOWED_UP_STATUS
    try {
        await applicationStore.createApplicationTrackerStatus({
            status: preset.status,
            icon: preset.icon,
            color: preset.color,
            kind: FOLLOWED_UP_STATUS.kind,
            applicationTrackerId: trackerId,
            // Names the step chased, the way the timeline shows it, so the history reads on its own.
            title: t('home.waitingOnYou.followedUpTitle', { step: chased.title ?? chased.status }),
            // All-day today and marked done: a record of what happened, not a plan.
            eventDate: startOfDay(props.now),
            eventHasTime: false,
            durationMinutes: null,
            location: null,
            contactMethod: null,
            completed: true,
            compensationId: null,
        })
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        saving.value.delete(trackerId)
    }
}
</script>

<style scoped>
/* The whole card tints, not just the button: a page-colored fill read as a hole in the card. */
.waiting-card {
    transition: background-color 150ms;
}

.waiting-card:has(> .waiting-open:hover),
.waiting-card:has(> .waiting-open:focus-visible) {
    background: var(--color-brand-50);
}

.waiting-answer {
    border: 1px solid var(--color-line);
    border-radius: 9999px;
    background: transparent;
    color: var(--color-ink);
    font: inherit;
    font-size: 0.75rem;
    font-weight: 600;
    padding: 0.125rem 0.625rem;
    cursor: pointer;
    transition:
        border-color 150ms,
        color 150ms;
}

.waiting-answer:hover,
.waiting-answer:focus-visible {
    border-color: var(--color-brand-500);
    color: var(--color-brand-600);
}

/* The affirmative answer wears the primary color, as every such button in the app does. */
.waiting-answer--primary,
.waiting-answer--primary:hover,
.waiting-answer--primary:focus-visible {
    border-color: var(--color-primary);
    background: var(--color-primary);
    color: #fff;
}

.waiting-answer--primary:hover,
.waiting-answer--primary:focus-visible {
    border-color: color-mix(in srgb, #000 8%, var(--color-primary));
    background: color-mix(in srgb, #000 8%, var(--color-primary));
}
</style>
