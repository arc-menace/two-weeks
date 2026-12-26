<script setup lang="ts">
import { useText } from '../../../i18n'

const { t } = useText()

// The home page's goal ring and activity chart, drawn with invented data.
const DONE = 4
const GOAL = 5
// Applications sent on each of the last ten days.
const DAYS = [2, 1, 3, 0, 2, 4, 1, 3, 2, 4]
const MAX = Math.max(...DAYS)
const SENT = DAYS.reduce((sum, count) => sum + count, 0)

const RADIUS = 26
const LENGTH = 2 * Math.PI * RADIUS
</script>

<template>
    <div class="piece goal" role="figure" :aria-label="t.pieces.goal.label">
        <div class="ring-row">
            <svg
                class="ring"
                viewBox="0 0 64 64"
                role="img"
                :aria-label="t.pieces.goal.progress({ done: DONE, goal: GOAL })"
            >
                <circle class="rail" cx="32" cy="32" :r="RADIUS" />
                <circle
                    class="progress"
                    cx="32"
                    cy="32"
                    :r="RADIUS"
                    :stroke-dasharray="LENGTH"
                    :stroke-dashoffset="LENGTH * (1 - DONE / GOAL)"
                />
                <text x="32" y="37" text-anchor="middle">{{ DONE }}/{{ GOAL }}</text>
            </svg>
            <p>
                <strong>{{ t.pieces.goal.heading }}</strong>
                <span>{{ t.pieces.goal.toGo({ count: GOAL - DONE }) }}</span>
            </p>
        </div>
        <div class="bars" aria-hidden="true">
            <span
                v-for="(count, i) in DAYS"
                :key="i"
                :style="{ height: `${(count / MAX) * 100}%` }"
            />
        </div>
        <p class="caption">{{ t.pieces.goal.sent({ count: SENT, days: DAYS.length }) }}</p>
    </div>
</template>

<style scoped>
.goal {
    padding: 0.9rem 1rem;
    box-shadow: var(--shadow-lift);
    font-size: 0.8125rem;
    line-height: 1.35;
}

.ring-row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
}

.ring {
    flex: none;
    width: 3.75rem;
    height: 3.75rem;
}

.ring circle {
    fill: none;
    stroke-width: 6;
}

.rail {
    stroke: var(--accent-soft);
}

.progress {
    stroke: var(--accent);
    stroke-linecap: round;
    transform: rotate(-90deg);
    transform-origin: center;
}

.ring text {
    fill: var(--ink);
    font-size: 15px;
    font-weight: 700;
}

p {
    margin: 0;
}

.ring-row p {
    display: flex;
    flex-direction: column;
}

.ring-row strong {
    font-size: 0.9375rem;
    font-weight: 650;
}

.ring-row span,
.caption {
    color: var(--ink-soft);
}

.bars {
    display: flex;
    align-items: flex-end;
    gap: 5px;
    height: 3rem;
    margin-top: 0.8rem;
    border-bottom: 1px solid var(--line);
}

.bars span {
    flex: 1;
    min-height: 2px;
    border-radius: 3px 3px 0 0;
    background: var(--accent);
}

.caption {
    margin-top: 0.4rem;
    font-size: 0.75rem;
}
</style>
