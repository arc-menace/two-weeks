<template>
    <div
        v-if="steps.length"
        class="tw-timeline"
        :style="{ '--tw-slots': SLOTS, '--tw-edge': `${50 / SLOTS}%` }"
    >
        <div
            v-for="step in steps"
            :key="step.status.id"
            class="tw-timeline__item"
            :title="step.status.status"
        >
            <TimelineMarker
                :icon="step.status.icon"
                :color="step.status.color"
                :complete="step.complete"
                class="tw-timeline__marker"
            />
            <div class="tw-timeline__title">{{ step.status.status }}</div>
            <div class="tw-timeline__subtitle">{{ step.subtitle }}</div>
        </div>
    </div>

    <p v-else class="text-ink-soft text-sm">{{ $t('application.timelineSummary.empty') }}</p>
</template>

<script setup lang="ts">
// The summary card's timeline: up to four steps around now, the status as the
// title and the date as the subtitle. Read-only; the details page edits through
// ApplicationTimelineDetails instead.
//
// It does not decide what "complete" means — that rule is in
// shared/applicationStatus.ts, so the summary card, the details page and the
// database all answer the question the same way.
import { computed } from 'vue'

import TimelineMarker from './TimelineMarker.vue'
import { formatEventDate } from '../../composables/eventDate'
import { compareStatuses, isStatusComplete } from '../../shared/applicationStatus'
import type { ApplicationTrackerStatus } from '../../models'

const props = withDefaults(
    defineProps<{
        statuses: ApplicationTrackerStatus[]
        /** The user's auto-complete setting, passed down rather than read off
         *  the store so this stays a pure function of its props. */
        autoComplete: boolean
        /** Shared from the page so every timeline on screen places "now"
         *  identically — two cards must not land on opposite sides of a date. */
        now?: Date
    }>(),
    { now: undefined },
)

/** Always four columns, so a short timeline's steps stay left-anchored; the
 *  line's fade ends at the centre of the outermost one. */
const SLOTS = 4

const ordered = computed(() => [...props.statuses].sort(compareStatuses))

function isComplete(status: ApplicationTrackerStatus) {
    return isStatusComplete(status, props.autoComplete, props.now)
}

/**
 * The last two completed steps and the next two that are not, which is the
 * window answering "where is this now, and what is next". A short side is not
 * backfilled from the other — a tracker with one event should read as one
 * event, not as a padded four.
 */
const visible = computed(() => {
    const complete = ordered.value.filter(isComplete)
    const upcoming = ordered.value.filter((s) => !isComplete(s))
    // Chosen by completion, shown by date: a step can be ticked ahead of an
    // earlier one that is not.
    const picked = new Set([...complete.slice(-2), ...upcoming.slice(0, 2)])
    return ordered.value.filter((s) => picked.has(s))
})

const steps = computed(() => {
    const now = props.now ?? new Date()
    return visible.value.map((status) => ({
        status,
        complete: isComplete(status),
        subtitle: status.eventDate ? formatEventDate(status.eventDate, now) : '',
    }))
})
</script>

<style scoped>
.tw-timeline {
    --tw-pad-top: 0.25rem;
    --tw-marker-size: 1.875rem;
    /* Where the line sits: the step's top padding plus half the marker, so the
       two cannot drift apart when either changes. */
    --tw-marker-center: calc(var(--tw-pad-top) + var(--tw-marker-size) / 2);
    position: relative;
    display: flex;
    width: 100%;
}

.tw-timeline__item {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: var(--tw-pad-top) 0.125rem;
    /* One slot each. Not growing keeps a short timeline's first step at the left. */
    flex: 0 1 calc(100% / var(--tw-slots));
    min-width: 0;
    overflow: hidden;
    text-align: center;
}

/* One line across the whole row rather than a connector per step, so it spans
   the card however few steps there are. Both ends fade out by the outermost
   step's centre. */
.tw-timeline::before {
    content: '';
    position: absolute;
    top: var(--tw-marker-center);
    left: 0;
    right: 0;
    height: 1.5px;
    background: linear-gradient(
        to right,
        transparent,
        currentColor var(--tw-edge),
        currentColor calc(100% - var(--tw-edge)),
        transparent
    );
    opacity: 0.25;
}

/* Above the line. An upcoming marker fills with the card's color (the marker's
   --tw-marker-bg), so the line stops at its edge. */
.tw-timeline__marker {
    --tw-marker-bg: var(--color-card);
    position: relative;
    margin-bottom: 0.375rem;
}

/* Long status names are the norm ("Take-Home Assessment"), and a label that
   reflows one to three lines drags the row out of line. One line, ellipsised;
   the full text is on the step's title attribute. */
.tw-timeline__title,
.tw-timeline__subtitle {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    line-height: 1.2;
}

.tw-timeline__title {
    font-size: 0.6875rem;
}

.tw-timeline__subtitle {
    font-size: 0.625rem;
    opacity: 0.75;
}
</style>
