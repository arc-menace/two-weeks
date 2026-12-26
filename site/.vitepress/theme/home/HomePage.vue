<script setup lang="ts">
// The UI pieces are drawn here, not captured from the app, so they can change with the AI switch; their data is invented (see build.md).
import { computed, useTemplateRef } from 'vue'
import { useText } from '../../i18n'
import { RichText } from '../../i18n/RichText'
import CompanyLookup from '../demo/CompanyLookup.vue'
import { watchHeroDownload } from '../heroDownload'
import SiteLink from '../SiteLink.vue'
import AiSlot from './AiSlot.vue'
import AiSwitch from './AiSwitch.vue'
import { useAiMode } from './aiMode'
import FaIcon from './FaIcon.vue'
import ApplicationCard, { type StatusEvent } from './pieces/ApplicationCard.vue'
import GoalCard from './pieces/GoalCard.vue'
import InterviewChat from './pieces/InterviewChat.vue'
import JournalEntry from './pieces/JournalEntry.vue'
import ListingRead from './pieces/ListingRead.vue'
import OfferTable from './pieces/OfferTable.vue'
import ResumePiece from './pieces/ResumePiece.vue'
import UpcomingCard from './pieces/UpcomingCard.vue'
import { LOGOS } from './logos'

const { aiOn } = useAiMode()
const { t, href } = useText()
const home = computed(() => t.value.home)

const heroDownload = useTemplateRef<HTMLElement>('heroDownload')
watchHeroDownload(heroDownload)

// Each status's look, in the order an application meets them.
const STATUSES = {
    saved: { icon: 'bookmark', tone: 'gray' },
    applied: { icon: 'check', tone: 'green' },
    phoneScreen: { icon: 'phone', tone: 'blue' },
    interview: { icon: 'user-tie', tone: 'blue' },
    offer: { icon: 'rocket', tone: 'purple' },
    ghosted: { icon: 'ghost', tone: 'gray' },
} as const
type Status = keyof typeof STATUSES

interface SampleApplication {
    title: string
    company: string
    pay?: string
    pros?: string
    dates: Partial<Record<Status, string>>
}

// An application's text as its card takes it. `outline` is the status drawn as an outline: one
// still to come, or the app's own "Ghosted".
function card({ dates, ...text }: SampleApplication, outline?: Status) {
    const events = (Object.keys(STATUSES) as Status[]).flatMap((status): StatusEvent[] => {
        const date = dates[status]
        const label = t.value.pieces.application.statuses[status]
        return date ? [{ ...STATUSES[status], label, date, outline: status === outline }] : []
    })
    return { ...text, events }
}

// The hero's application; the Upcoming card beside it names the same one.
const marketing = computed(() => ({
    ...card(t.value.pieces.application.marketing, 'interview'),
    logo: LOGOS.tidewell,
    starred: true,
}))

// A search of its own under "Every application", so the section shows a whole list: one at each
// end of the timeline (an offer, a ghosting) and one in the middle.
const teaching = computed(() => {
    const { primaryTeacher, englishTeacher, scienceTeacher } = t.value.pieces.application
    return [
        { ...card(primaryTeacher), starred: true, selected: true },
        card(englishTeacher, 'interview'),
        card(scienceTeacher, 'ghosted'),
    ]
})

// `ai` shows only with the switch on.
const extras = computed<{ title: string; body: string; ai?: string }[]>(() =>
    Object.values(home.value.extras.items),
)
</script>

<template>
    <section class="hero">
        <div class="container hero-grid">
            <div class="hero-text">
                <h1>
                    <span>{{ home.hero.title.track }}</span>
                    <span>{{ home.hero.title.build }}</span>
                    <span
                        ><RichText :text="home.hero.title.handIn"
                            ><template #mark="{ text }"
                                ><span class="mark">{{ text }}</span></template
                            ></RichText
                        ></span
                    >
                </h1>
                <p class="sub">{{ home.hero.lead }}</p>
                <div class="actions">
                    <!-- The download page, not a direct installer: it lists every platform and the
                         setup steps that come after. -->
                    <a
                        ref="heroDownload"
                        :href="href('/download')"
                        class="button button-large hero-download"
                        data-umami-event="download-cta"
                        data-umami-event-from="hero"
                        >{{ home.hero.download }}</a
                    >
                </div>
                <ul class="promises" role="list">
                    <li><FaIcon name="circle-check" /> {{ home.hero.noAccount }}</li>
                    <li><FaIcon name="circle-check" /> {{ home.hero.noSubscription }}</li>
                    <li>
                        <FaIcon name="circle-check" />
                        {{ ' ' }}<SiteLink to="/privacy">{{ home.hero.privacy }}</SiteLink>
                    </li>
                </ul>
            </div>

            <div class="collage">
                <ApplicationCard class="c-app" v-bind="marketing" />
                <UpcomingCard class="c-upcoming" />
                <GoalCard class="c-goal" :class="{ away: aiOn }" />
                <InterviewChat class="c-chat" :class="{ shown: aiOn }" compact />
            </div>
        </div>
    </section>

    <section class="ai-band" :class="{ on: aiOn }">
        <div class="container ai-grid">
            <div>
                <h2>{{ home.ai.title }}</h2>
                <div class="lead-swap">
                    <p class="lead" :class="{ away: !aiOn }">{{ home.ai.on }}</p>
                    <p class="lead" :class="{ away: aiOn }">{{ home.ai.off }}</p>
                </div>
                <div class="big-switch">
                    <AiSwitch large />
                </div>
            </div>
            <div class="ai-list">
                <!-- `role`: Safari drops a list's semantics once its markers are styled away. -->
                <ul role="list">
                    <li v-for="feature in home.ai.features" :key="feature.name">
                        <strong>{{ feature.name }}</strong>
                        <span>{{ feature.body }}</span>
                    </li>
                </ul>
            </div>
        </div>
    </section>

    <section id="features" class="container feature">
        <div class="feature-text">
            <h2>{{ home.applications.title }}</h2>
            <p class="lead">{{ home.applications.lead }}</p>
            <p class="also">{{ home.applications.also }}</p>
        </div>
        <div class="stage stack">
            <ApplicationCard
                v-for="(app, index) in teaching"
                :key="app.title"
                :class="`s-app-${index + 1}`"
                v-bind="app"
            />
        </div>
    </section>

    <section id="listing" class="container">
        <ListingRead>
            <h2>{{ home.listing.title }}</h2>
            <p class="lead">{{ home.listing.lead }}</p>
            <template #ai>
                <AiSlot :text="home.listing.ai.text">
                    <p class="mini">
                        <span class="mini-button"
                            ><FaIcon name="robot" /> {{ home.listing.ai.button }}</span
                        >
                        <span><FaIcon name="check" /> {{ home.listing.ai.result }}</span>
                    </p>
                </AiSlot>
            </template>
        </ListingRead>
    </section>

    <section id="lookup" class="container">
        <CompanyLookup>
            <h2>{{ t.lookup.title }}</h2>
            <p class="lead">{{ t.lookup.lead }}</p>
            <template #ai>
                <AiSlot :text="t.lookup.ai.text">
                    <ul class="mini-review" role="list">
                        <li v-for="text in [t.lookup.ai.funding, t.lookup.ai.rating]" :key="text">
                            <FaIcon name="circle-check" />
                            <span
                                ><RichText :text="text"
                                    ><template #b="{ text: name }"
                                        ><b>{{ name }}</b></template
                                    ><template #u="{ text: source }"
                                        ><u>{{ source }}</u></template
                                    ></RichText
                                ></span
                            >
                        </li>
                    </ul>
                </AiSlot>
            </template>
        </CompanyLookup>
    </section>

    <section class="container feature flip">
        <div class="feature-text">
            <h2>{{ home.resumes.title }}</h2>
            <p class="lead">{{ home.resumes.lead }}</p>
            <p class="also">{{ home.resumes.style }}</p>
            <p class="also">{{ home.resumes.checks }}</p>
            <AiSlot :text="home.resumes.ai" />
        </div>
        <div class="stage">
            <ResumePiece />
        </div>
    </section>

    <section class="container feature">
        <div class="feature-text">
            <h2>{{ home.journal.title }}</h2>
            <p class="lead">{{ home.journal.lead }}</p>
            <AiSlot :text="home.journal.ai" />
        </div>
        <div class="stage journal-stage">
            <JournalEntry class="s-journal" />
            <InterviewChat class="s-chat" :class="{ shown: aiOn }" />
        </div>
    </section>

    <section class="container">
        <h2>{{ home.offers.title }}</h2>
        <p class="lead">{{ home.offers.lead }}</p>
        <div class="stage offers">
            <OfferTable />
        </div>
    </section>

    <section class="container">
        <h2>{{ home.extras.title }}</h2>
        <dl class="also-list">
            <div v-for="extra in extras" :key="extra.title">
                <dt>{{ extra.title }}</dt>
                <dd>
                    {{ extra.body }}
                    <span v-if="extra.ai" v-show="aiOn" class="ai-note">{{ extra.ai }}</span>
                </dd>
            </div>
        </dl>
    </section>
</template>

<style scoped>
section {
    padding-block: clamp(3rem, 7vw, 5.5rem);
}

h1,
h2,
p {
    margin: 0;
}

/* Sized so the longest phrase, "Track applications,", fits its column: the full width here,
   and the hero's text column once the cards sit beside it (below). The rem part keeps it
   growing with the reader's own text size, which a bare vw ignores. */
h1 {
    font-size: clamp(1.75rem, 0.5rem + 7.5vw, 4rem);
    font-weight: 800;
    line-height: 1.04;
    letter-spacing: -0.035em;
}

/* One phrase to a line, so a break never lands inside "build resumes". */
h1 > span {
    display: block;
}

h2 {
    font-size: clamp(1.75rem, 0.25rem + 3.2vw, 2.5rem);
    font-weight: 800;
    line-height: 1.12;
    letter-spacing: -0.025em;
    text-wrap: balance;
}

.lead {
    max-width: 34rem;
    margin-top: 1rem;
    color: var(--ink-soft);
    font-size: 1.125rem;
    text-wrap: pretty;
}

/* A feature's smaller points, after its lead. */
.also {
    max-width: 34rem;
    margin-top: 0.75rem;
    color: var(--ink-soft);
    text-wrap: pretty;
}

/* Hero */

.hero {
    padding-block: clamp(2.5rem, 6vw, 5rem) clamp(3rem, 6vw, 5rem);
}

.hero-grid {
    display: grid;
    gap: 3rem;
    align-items: start;
}

/* The brand's teal, as a highlighter stroke under the product's name. */
.mark {
    background: linear-gradient(
        transparent 62%,
        color-mix(in srgb, var(--accent) 38%, transparent) 62%
    );
    white-space: nowrap;
}

.sub {
    max-width: 32rem;
    margin-top: 1.4rem;
    color: var(--ink-soft);
    font-size: 1.25rem;
    line-height: 1.5;
    text-wrap: pretty;
}

.actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 1rem 1.5rem;
    margin-top: 2rem;
}

/* The hero's only action, so it gets the room; the full width on a phone. */
.hero-download {
    padding-inline: 5.25rem;
}

@media (max-width: 29.99rem) {
    .hero-download {
        width: 100%;
        padding-inline: 1.6rem;
    }
}

/* Stacked on a phone, side by side once both fit on one line. */
.promises {
    display: flex;
    flex-direction: column;
    gap: 0.6rem 2rem;
    margin: 2.5rem 0 0;
    padding: 0;
    color: var(--ink-soft);
    font-size: 1.25rem;
    font-weight: 700;
    list-style: none;
}

.promises li {
    display: inline-flex;
    align-items: center;
    gap: 0.6rem;
}

.promises .fa {
    color: var(--accent);
}

/* Reads as one of the promises; the underline still shows it leads to the privacy page. */
.promises a {
    color: inherit;
    text-decoration-color: var(--line);
    text-underline-offset: 0.2em;
}

.promises a:hover {
    color: var(--ink);
}

@media (min-width: 30rem) {
    .promises {
        flex-direction: row;
        flex-wrap: wrap;
    }
}

/* Overlapping cards: a 12-column grid whose rows pull up into each other. */
.collage {
    display: grid;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    align-content: start;
    align-items: start;
    max-width: 34rem;
    margin-inline: auto;
}

.c-app {
    grid-column: 1 / 12;
    z-index: 1;
}

.c-upcoming {
    grid-column: 2 / 13;
    z-index: 2;
    margin-top: -0.6rem;
}

.c-goal {
    grid-row: 3;
    grid-column: 1 / 9;
    z-index: 3;
    margin-top: -0.6rem;
    transition:
        opacity 0.3s ease,
        visibility 0s;
}

/* The AI interview is always laid out and only shown with the switch on, so the page keeps its
   height: here in the hero, and over the journal further down. */
.c-chat,
.s-chat {
    visibility: hidden;
    opacity: 0;
    transition:
        opacity 0.3s ease,
        visibility 0s 0.3s;
}

.c-chat.shown,
.s-chat.shown {
    visibility: visible;
    opacity: 1;
    transition: opacity 0.3s ease;
}

/* On a phone it takes the goal card's place; wider, it sits beside it. */
.c-chat {
    grid-row: 3;
    grid-column: 2 / 13;
    z-index: 4;
    margin-top: -0.6rem;
}

.c-goal.away {
    visibility: hidden;
    opacity: 0;
    transition:
        opacity 0.3s ease,
        visibility 0s 0.3s;
}

@media (min-width: 60rem) {
    /* The text column is 11/21 of the page less its gutters and gap; this keeps the longest
       phrase inside it up to the width where 4rem fits. */
    h1 {
        font-size: clamp(2.75rem, 6vw - 0.5rem, 3.875rem);
    }

    .hero-grid {
        grid-template-columns: 11fr 10fr;
        gap: 3.5rem;
    }

    .collage {
        margin-top: 0.75rem;
    }

    .c-app {
        grid-column: 1 / 10;
    }

    .c-upcoming {
        grid-column: 4 / 13;
        margin-top: -0.75rem;
    }

    .c-goal {
        grid-column: 1 / 6;
        margin-top: -0.75rem;
    }

    .c-goal.away {
        visibility: visible;
        opacity: 1;
    }

    .c-chat {
        grid-column: 6 / 13;
        margin-top: 0.75rem;
        margin-inline-start: 0.75rem;
    }
}

/* AI band */

.ai-band {
    background: var(--tint);
    transition: background 0.4s ease;
}

.ai-band.on {
    background: var(--ai-soft);
}

.ai-grid {
    display: grid;
    gap: 2.5rem;
    align-items: center;
}

/* Both texts share one cell, sized by the longer, so swapping them doesn't move the switch. */
.lead-swap {
    display: grid;
    margin-top: 1rem;
}

.lead-swap .lead {
    grid-area: 1 / 1;
    margin-top: 0;
    transition: opacity 0.25s ease;
}

.lead-swap .away {
    visibility: hidden;
    opacity: 0;
}

.big-switch {
    margin-top: 1.75rem;
}

.ai-list {
    padding: 1.25rem 1.4rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    background: var(--card);
}

.ai-list :is(strong, span) {
    transition: color 0.3s ease;
}

/* Dimmed, not hidden, while off: the list is what the switch would add. Dimmed a step in ink, not
   by opacity, which took the text under 4.5:1. */
.ai-band:not(.on) .ai-list strong {
    color: var(--ink-soft);
}

.ai-band:not(.on) .ai-list span {
    color: var(--ink-faint);
}

.ai-list ul {
    margin: 0;
    padding: 0;
    list-style: none;
}

/* Readable either way: the text beside it says AI is optional. */
.ai-list li {
    display: flex;
    flex-direction: column;
    padding-block: 0.75rem;
}

.ai-list li + li {
    border-top: 1px solid var(--line);
}

.ai-list li:first-child {
    padding-top: 0;
}

.ai-list li:last-child {
    padding-bottom: 0;
}

.ai-list li span {
    color: var(--ink-soft);
    font-size: 0.9688rem;
}

@media (min-width: 60rem) {
    .ai-grid {
        grid-template-columns: 1fr 1fr;
        gap: 4rem;
    }
}

/* Feature rows */

.feature {
    display: grid;
    gap: 2rem;
    align-items: center;
}

.stack {
    display: flex;
    flex-direction: column;
}

/* A loose cascade, each card tucked under the one above, so they read as a list. */
.s-app-1 {
    z-index: 3;
    align-self: flex-end;
    width: 90%;
}

.s-app-2 {
    z-index: 2;
    width: 88%;
    margin-top: -0.75rem;
}

.s-app-3 {
    z-index: 1;
    align-self: flex-end;
    width: 80%;
    margin-top: -0.75rem;
}

/* The journal and the interview share one cell, sized by the taller. Off, the journal shows
   whole; on, the interview sits over its lower entries and hangs just past its foot. */
.journal-stage {
    display: grid;
}

.s-journal,
.s-chat {
    grid-area: 1 / 1;
}

.s-journal {
    align-self: start;
    margin-bottom: 1.25rem;
}

.s-chat {
    z-index: 1;
    align-self: end;
    justify-self: end;
    width: 88%;
}

@media (min-width: 60rem) {
    .feature {
        grid-template-columns: 5fr 6fr;
        gap: 4rem;
    }

    .feature.flip .feature-text {
        order: 2;
    }

    .feature.flip {
        grid-template-columns: 6fr 5fr;
    }
}

/* Under its text, not beside it: the table's four columns don't fit half the page. */
.offers {
    margin-top: 2rem;
}

.offers > * {
    max-width: 48rem;
    margin-inline: auto;
}

/* The small mock controls inside an AI slot. */
.mini,
.mini-review {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
    margin: 0;
    padding: 0;
    font-family: var(--font-ui);
    font-size: 0.8125rem;
    list-style: none;
}

.mini > span,
.mini-review li {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
}

.mini-button {
    padding: 0.3rem 0.75rem;
    border: 1px solid var(--ai-line);
    border-radius: 8px;
    background: var(--card);
    color: var(--ai);
    font-weight: 650;
}

.mini .fa,
.mini-review .fa {
    color: var(--ai);
}

.mini-review {
    flex-direction: column;
    align-items: flex-start;
}

.mini-review u {
    color: var(--ai);
}

/* Also in the app */

.also-list {
    display: grid;
    gap: 1.5rem 4rem;
    margin: 2rem 0 0;
}

.also-list div {
    padding-top: 1rem;
    border-top: 1px solid var(--line);
}

.also-list dt {
    font-size: 1.1875rem;
    font-weight: 750;
    line-height: 1.25;
    letter-spacing: -0.01em;
}

.also-list dd {
    max-width: 30rem;
    margin: 0.35rem 0 0;
    color: var(--ink-soft);
}

/* Shown only with AI on, like the AiSlot boxes; the brand's text teal marks it as the extra. */
.ai-note {
    color: var(--link);
    font-weight: 600;
}

@media (min-width: 48rem) {
    .also-list {
        grid-template-columns: 1fr 1fr;
    }
}
</style>
