<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import FaIcon from '../FaIcon.vue'

// A drawn stand-in for reading a pasted listing, not a live one: a browser can read almost no
// board's listing (CORS). The default slot is the section's heading and text, `ai` goes under
// the link. Invented listing.
const LISTING_URL = 'jobs.example.com/st-brigid-medical/registered-nurse-icu'

// The app's own labels and wording (JobListingFields.vue, ApplicationOverview.vue), so it reads as
// the app's form.
const FIELDS = [
    ['Job title', 'Registered Nurse, ICU'],
    ['Company', 'St. Brigid Medical Center'],
    ['Pay', '$44–$56/hr'],
    ['Benefits', 'Health insurance · Tuition help · Sign-on bonus'],
    ['Location', 'Portland, OR'],
    ['Workplace', 'Onsite'],
    ['Employment', 'Full-time'],
    ['Date posted', 'Nov 10, 2026'],
]

const DESCRIPTION = `**About the role**
St. Brigid Medical Center is hiring an RN for its 24-bed adult intensive care unit, working three 12-hour night shifts a week.

**What you'll do**
- Care for two critically ill patients a shift
- Work with physicians, respiratory therapists and families on each care plan`

// The description fills last, after every field.
const STEPS = FIELDS.length + 1
const STEP_MS = 280
// The first row spins longer, standing in for fetching the page before any field can fill.
const FIRST_STEP_EXTRA_MS = 500

// Rows below `filled` show their value, the row at `filled` spins; -1 is the blank form.
const filled = ref(-1)
let timer: ReturnType<typeof setTimeout> | undefined

// What a screen reader hears once a click on Read has filled the form, which it can't see fill.
const announcement = ref('')

// Restarts from blank, so Read mid-fill replays it instead of being ignored. Only a click is
// announced: the play on scrolling into view would interrupt whatever is being read.
function read(announce = false) {
    clearTimeout(timer)
    announcement.value = ''
    filled.value = 0
    const step = () => {
        filled.value++
        if (filled.value < STEPS) timer = setTimeout(step, STEP_MS)
        else if (announce)
            announcement.value = `Filled in ${FIELDS.length} fields and the description.`
    }
    timer = setTimeout(step, STEP_MS + FIRST_STEP_EXTRA_MS)
}

function rowState(index: number) {
    if (filled.value < 0 || index > filled.value) return 'blank'
    return index === filled.value && filled.value < STEPS ? 'reading' : 'done'
}

// Plays once on its own the first time the card is mostly on screen, so a visitor sees it read.
const card = useTemplateRef<HTMLElement>('card')
let observer: IntersectionObserver | undefined

onMounted(() => {
    if (!card.value) return
    observer = new IntersectionObserver(
        ([entry]) => {
            if (!entry!.isIntersecting) return
            observer?.disconnect()
            if (filled.value < 0) read()
        },
        { threshold: 0.5 },
    )
    observer.observe(card.value)
})

onBeforeUnmount(() => {
    clearTimeout(timer)
    observer?.disconnect()
})
</script>

<template>
    <div class="split">
        <div class="ask">
            <slot />
            <div class="paste">
                <p class="label">In the app, paste a link to a job listing</p>
                <div class="inline-field">
                    <FaIcon name="link" />
                    <span class="url">{{ LISTING_URL }}</span>
                    <button type="button" class="button" @click="read(true)">Read</button>
                </div>
            </div>
        </div>
        <div class="stage">
            <article
                ref="card"
                class="piece listing"
                role="figure"
                aria-label="Example listing, read into the app"
                :aria-busy="filled >= 0 && filled < STEPS"
            >
                <header>
                    <strong>Add an application</strong>
                </header>
                <dl>
                    <div
                        v-for="([label, value], index) in FIELDS"
                        :key="label"
                        :class="rowState(index)"
                    >
                        <dt>{{ label }}</dt>
                        <dd>
                            <FaIcon
                                :name="rowState(index) === 'reading' ? 'circle-notch' : 'check'"
                            />
                            <span class="value">{{ value }}</span>
                        </dd>
                    </div>
                </dl>
                <p class="description-label">Description, saved as Markdown</p>
                <div class="description-row" :class="rowState(FIELDS.length)">
                    <FaIcon name="circle-notch" />
                    <p class="description">{{ DESCRIPTION }}</p>
                </div>
            </article>
        </div>
        <p class="visually-hidden" role="status">{{ announcement }}</p>
        <!-- A grid item of its own: after the card on a phone, under the link once side by side.
             Unwrapped, so a slot hidden with AI off leaves no gap. -->
        <slot name="ai" />
    </div>
</template>

<style scoped>
.paste {
    margin-top: 1.5rem;
}

.label {
    margin: 0 0 0.4rem;
    font-weight: 700;
}

/* The link is drawn, not an input: no text cursor, so it doesn't pass for the lookup's real field.
   Only the button plays the read. */
.inline-field {
    pointer-events: none;
}

.inline-field .button {
    pointer-events: auto;
}

.url {
    flex: 1;
    min-width: 0;
    padding: 0.35rem 0;
    overflow: hidden;
    color: var(--ink);
    text-overflow: ellipsis;
    white-space: nowrap;
}

.listing {
    padding: 1.1rem 1.2rem;
    box-shadow: var(--shadow-lift);
    font-size: 0.875rem;
    line-height: 1.45;
    overflow-wrap: anywhere;
}

header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
}

header strong {
    font-size: 1.0625rem;
    font-weight: 650;
}

dl {
    display: grid;
    gap: 0.3rem;
    margin: 0.9rem 0 0;
}

dl div {
    display: flex;
    gap: 0.75rem;
}

dt {
    flex: none;
    width: 6.25rem;
    color: var(--ink-soft);
}

dd {
    display: flex;
    align-items: baseline;
    gap: 0.4rem;
    margin: 0;
    font-weight: 600;
}

dd .fa {
    flex: none;
    color: var(--accent);
    font-size: 0.75rem;
}

.description-label {
    margin: 0.9rem 0 0;
    padding-top: 0.8rem;
    border-top: 1px solid var(--line);
    color: var(--ink-soft);
    font-size: 0.75rem;
    font-weight: 650;
}

/* Shown as stored, so the Markdown the app saves is visible. */
.description {
    margin: 0.3rem 0 0;
    color: var(--ink-soft);
    white-space: pre-line;
}

/* Blank rows keep their text's height, hidden, so the card doesn't grow as it fills. Only the
   reveal fades; Read mid-way blanks the card at once. */
.blank .fa,
.blank .value,
.blank .description,
.reading .value,
.reading .description {
    opacity: 0;
}

.done .value,
.done .description {
    transition: opacity 0.35s ease;
}

.description-row {
    position: relative;
}

/* Only drawn while the description is being read; it sits where the text will start. */
.description-row > .fa {
    position: absolute;
    top: 0.5rem;
    left: 0;
    display: none;
    color: var(--accent);
    font-size: 0.75rem;
}

.description-row.reading > .fa {
    display: inline-block;
}

.reading .fa {
    animation: spin 0.9s linear infinite;
}

@media (prefers-reduced-motion: reduce) {
    .reading .fa {
        animation-duration: 3s;
    }
}

@keyframes spin {
    to {
        transform: rotate(360deg);
    }
}
</style>
