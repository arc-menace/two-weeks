<script setup lang="ts">
import { useText } from '../../../i18n'
import { RichText } from '../../../i18n/RichText'
import FaIcon from '../FaIcon.vue'
import type { IconName } from '../icons'
import type { Tone } from './tones'

// An application card as the app's list shows it, drawn here rather than captured, with
// invented data. `outline` is a status event that hasn't happened yet.
export type StatusEvent = {
    icon: IconName
    label: string
    date: string
    tone: Tone
    outline?: boolean
}

defineProps<{
    title: string
    company: string
    /** The company's mark, from home/logos. */
    logo?: string
    pay?: string
    /** "3 pros · 1 con · <b>Score +7</b>" */
    pros?: string
    events: StatusEvent[]
    starred?: boolean
    selected?: boolean
}>()
const { t } = useText()
</script>

<template>
    <div
        class="piece app-card"
        :class="{ selected }"
        role="figure"
        :aria-label="t.pieces.application.label"
    >
        <!-- The logo beside the text, as the app's card has it. -->
        <div class="identity">
            <img v-if="logo" class="logo-mark" :src="logo" alt="" />
            <div class="text">
                <div class="top">
                    <p class="title">{{ title }}</p>
                    <FaIcon v-if="starred" name="star" class="star" />
                </div>
                <p class="company">{{ company }}</p>
                <p v-if="pay" class="pay">{{ pay }}</p>
                <p v-if="pros" class="pros">
                    <RichText :text="pros"
                        ><template #b="{ text }"
                            ><b>{{ text }}</b></template
                        ></RichText
                    >
                </p>
            </div>
        </div>
        <!-- `role`: Safari drops a list's semantics once its markers are styled away. -->
        <ol class="timeline" role="list">
            <li
                v-for="event in events"
                :key="event.label"
                :class="[`tone-${event.tone}`, { outline: event.outline }]"
            >
                <span class="dot"><FaIcon :name="event.icon" /></span>
                <span class="event-label">{{ event.label }}</span>
                <span class="event-date">{{ event.date }}</span>
            </li>
        </ol>
    </div>
</template>

<style scoped>
.app-card {
    padding: 1rem 1.1rem 0.9rem;
    box-shadow: var(--shadow);
    font-size: 0.875rem;
    line-height: 1.4;
}

.app-card.selected {
    border-color: var(--accent);
    box-shadow:
        0 0 0 1px var(--accent),
        var(--shadow-lift);
}

.identity {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
}

.identity .logo-mark {
    width: 2.5rem;
    height: 2.5rem;
}

/* min-width: 0, so a long title ellipsizes instead of pushing the card wider. */
.text {
    flex: 1;
    min-width: 0;
}

.top {
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
}

p {
    margin: 0;
}

.title {
    overflow: hidden;
    font-size: 1rem;
    font-weight: 650;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.star {
    margin-top: 0.15rem;
    color: var(--accent);
}

.company {
    color: var(--ink-soft);
}

.pay {
    margin-top: 0.3rem;
}

.pros {
    color: var(--ink-soft);
}

.pros b {
    color: var(--link);
    font-weight: 650;
}

.timeline {
    position: relative;
    display: flex;
    gap: 0.25rem;
    margin: 0.9rem 0 0;
    padding: 0;
    list-style: none;
}

/* The line the dots sit on. */
.timeline::before {
    position: absolute;
    top: 1rem;
    inset-inline: 0;
    height: 2px;
    background: var(--line);
    content: '';
}

.timeline li {
    position: relative;
    display: flex;
    flex: 0 1 5.25rem;
    flex-direction: column;
    align-items: center;
    min-width: 0;
    text-align: center;
}

.dot {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border: 2px solid var(--tone);
    border-radius: 50%;
    background: var(--tone);
    color: #fff;
    font-size: 0.8125rem;
}

.outline .dot {
    background: var(--card);
    color: var(--tone);
}

.event-label {
    max-width: 100%;
    margin-top: 0.3rem;
    overflow: hidden;
    font-size: 0.75rem;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.event-date {
    color: var(--ink-faint);
    font-size: 0.6875rem;
}
</style>
