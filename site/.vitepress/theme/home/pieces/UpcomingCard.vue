<script setup lang="ts">
import FaIcon from '../FaIcon.vue'
import type { IconName } from '../icons'
import type { Tone } from './tones'

// The home page's "Upcoming" list, drawn with invented data.
const EVENTS: {
    month: string
    day: string
    icon: IconName
    tone: Tone
    what: string
    where: string
    when: string
}[] = [
    {
        month: 'NOV',
        day: '17',
        icon: 'user-tie',
        tone: 'blue',
        what: 'Interview',
        where: 'Marketing Manager · Tidewell Health',
        when: 'Tue, 2:00 PM',
    },
    {
        month: 'NOV',
        day: '19',
        icon: 'phone',
        tone: 'blue',
        what: 'Phone screen',
        where: 'Brand Lead · Larchmere Labs',
        when: 'Thu, 10:30 AM',
    },
    {
        month: 'NOV',
        day: '20',
        icon: 'hourglass-half',
        tone: 'amber',
        what: 'Offer deadline',
        where: 'Content Director · Kitepay',
        when: 'Fri, 5:00 PM',
    },
]
</script>

<template>
    <div class="piece upcoming" role="figure" aria-label="Example upcoming events">
        <p class="heading">Upcoming</p>
        <!-- `role`: Safari drops a list's semantics once its markers are styled away. -->
        <ul role="list">
            <li v-for="event in EVENTS" :key="event.what">
                <span class="date">
                    <span class="month">{{ event.month }}</span>
                    <span class="day">{{ event.day }}</span>
                </span>
                <span class="what">
                    <span class="name">
                        <FaIcon :name="event.icon" :class="`tone-${event.tone}`" />
                        {{ event.what }}
                    </span>
                    <span class="where">{{ event.where }}</span>
                </span>
                <span class="when">{{ event.when }}</span>
            </li>
        </ul>
    </div>
</template>

<style scoped>
.upcoming {
    padding: 0.9rem 1rem;
    box-shadow: var(--shadow-lift);
    font-size: 0.8125rem;
    line-height: 1.35;
}

.heading {
    margin: 0 0 0.6rem;
    font-size: 0.9375rem;
    font-weight: 650;
}

ul {
    display: grid;
    gap: 0.55rem;
    margin: 0;
    padding: 0;
    list-style: none;
    container-type: inline-size;
}

li {
    display: flex;
    align-items: center;
    gap: 0.65rem;
}

.date {
    display: flex;
    flex: none;
    flex-direction: column;
    align-items: center;
    width: 2.4rem;
    padding: 0.2rem 0;
    border-radius: 8px;
    background: var(--surface);
}

.month {
    color: var(--ink-soft);
    font-size: 0.5625rem;
    font-weight: 700;
    letter-spacing: 0.06em;
}

.day {
    font-size: 0.9375rem;
    font-weight: 650;
    line-height: 1.1;
}

.what {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
}

.name {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    font-weight: 650;
}

.name .fa {
    color: var(--tone);
}

.where {
    overflow: hidden;
    color: var(--ink-soft);
    font-size: 0.75rem;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.when {
    flex: none;
    color: var(--ink-soft);
    font-size: 0.75rem;
}

/* The time is the first thing to go when the card is narrow. */
@container (max-width: 19rem) {
    .when {
        display: none;
    }
}
</style>
