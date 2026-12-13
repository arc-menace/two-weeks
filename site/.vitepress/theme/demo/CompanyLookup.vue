<script setup lang="ts">
import { reactive, ref } from 'vue'
import type { CompanyProfile, SourceOutcome } from '../../../../src/shared/companyProfile'
import { track } from '../analytics'
import FaIcon from '../home/FaIcon.vue'
import type { IconName } from '../home/icons'
import CompanyProfileCard from './CompanyProfileCard.vue'
import { DEMO_SOURCES, type DemoSource } from './demoSources'
import { SAMPLE_HOST, SAMPLE_MARK, SAMPLE_NAME, SAMPLE_PROFILE } from './sampleProfile'

// The app's company lookup, live. The default slot is the section's heading and text; the card
// shows the invented sample until a lookup replaces it.
const SOURCE_LABELS: Record<DemoSource, string> = {
    wikidata: 'Wikipedia and Wikidata',
    jobs: 'Job board',
    dns: 'Email and tools',
    sec: 'SEC filings',
    gleif: 'Legal registry',
}

const OUTCOMES: Record<SourceOutcome | 'pending', { icon: IconName; text: string }> = {
    pending: { icon: 'circle-notch', text: 'looking' },
    found: { icon: 'check', text: 'found' },
    none: { icon: 'minus', text: 'nothing found' },
    error: { icon: 'triangle-exclamation', text: "couldn't reach it" },
    skipped: { icon: 'minus', text: 'not needed' },
}

const address = ref('')
const field = ref<HTMLInputElement | null>(null)
const running = ref(false)
const message = ref('')
// Set when what was typed can't be looked up, and cleared as soon as it is edited.
const invalid = ref(false)
const progress = reactive<Partial<Record<DemoSource, SourceOutcome | 'pending'>>>({})
const result = ref<{
    name: string
    host: string
    logos: string[]
    profile: CompanyProfile
} | null>(null)
// A slow lookup that finishes after a newer one started is dropped.
let run = 0

async function submit() {
    const typed = address.value.trim()
    if (running.value) return
    // A new try isn't the last one's error until it fails too.
    invalid.value = false
    // `required` stops an empty field before this; only spaces get here.
    if (!typed) return reject("That doesn't look like a website. Try something like company.com.")
    const mine = ++run
    running.value = true
    message.value = `Looking up ${typed}…`
    for (const source of DEMO_SOURCES) progress[source] = 'pending'

    // Loaded on first use: the sources and the domain list are most of this page's script.
    const found = await import('./lookup')
        .then(({ lookupCompany }) =>
            lookupCompany(typed, (source, outcome) => {
                if (mine === run) progress[source] = outcome
            }),
        )
        .catch(() => null)
    if (mine !== run) return
    running.value = false

    // The outcome only, never what was typed: privacy.md says the site receives nothing about the
    // company.
    track('company-lookup', {
        result: found?.kind ?? 'load-failed',
        sources: DEMO_SOURCES.filter((source) => progress[source] === 'found').length,
    })

    if (!found) {
        for (const source of DEMO_SOURCES) delete progress[source]
        message.value = "The lookup couldn't load. Check your connection and try again."
        return
    }

    if (found.kind === 'profile') {
        result.value = found
        const hits = DEMO_SOURCES.filter((source) => progress[source] === 'found').length
        // The sample beside it came from the app, so say why a live result can hold less.
        message.value =
            `${hits} of ${DEMO_SOURCES.length} sources had something on ${found.host}. ` +
            "The app also reads the company's own website, so it usually finds more."
        return
    }
    for (const source of DEMO_SOURCES) delete progress[source]
    reject(
        found.kind === 'platform'
            ? `That's a page on ${found.platform}, which many companies share. Try the company's own website.`
            : "That doesn't look like a website. Try something like company.com.",
    )
}

// The field is marked and focused, so the message below it is read as its error.
function reject(why: string) {
    message.value = why
    invalid.value = true
    const input = field.value
    const active = document.activeElement
    // A lookup can take seconds: focus comes back only if it hasn't gone elsewhere (the disabled
    // button drops it to <body>), and without scrolling to a field the visitor scrolled away from.
    if (input && (!active || active === document.body || input.form?.contains(active))) {
        input.focus({ preventScroll: true })
    }
}
</script>

<template>
    <div class="split">
        <div class="ask">
            <slot />
            <search>
                <form @submit.prevent="submit">
                    <label for="lookup-address">Try it with a real company's website</label>
                    <div class="inline-field">
                        <FaIcon name="magnifying-glass" />
                        <!-- Text, not url: `type="url"` would refuse "company.com" for its
                             missing scheme. -->
                        <input
                            id="lookup-address"
                            ref="field"
                            v-model="address"
                            name="website"
                            type="text"
                            inputmode="url"
                            enterkeyhint="search"
                            placeholder="company.com"
                            autocapitalize="none"
                            autocorrect="off"
                            spellcheck="false"
                            maxlength="200"
                            required
                            :aria-invalid="invalid || undefined"
                            :aria-describedby="invalid ? 'lookup-status' : undefined"
                            @input="invalid = false"
                        />
                        <!-- Off only while a lookup runs: an empty field is the browser's to
                             point out on submit, not a dead button's. -->
                        <button type="submit" class="button" :disabled="running">
                            {{ running ? 'Looking…' : 'Look up' }}
                        </button>
                    </div>
                </form>
            </search>
            <p class="notice">
                Runs in your browser. What you type goes to Wikidata, Wikipedia, GLEIF, SEC EDGAR,
                Greenhouse and Cloudflare DNS, and the company's site is asked for its icon.
                <a href="/privacy#this-website">Privacy</a>
            </p>
            <p id="lookup-status" class="status" role="status">{{ message }}</p>
            <!-- `role`: Safari drops a list's semantics once its markers are styled away. -->
            <ul v-if="Object.keys(progress).length" class="sources" role="list">
                <li v-for="source in DEMO_SOURCES" :key="source" :class="progress[source]">
                    <FaIcon :name="OUTCOMES[progress[source] ?? 'pending'].icon" />
                    <span>{{ SOURCE_LABELS[source] }}</span>
                    <small>{{ OUTCOMES[progress[source] ?? 'pending'].text }}</small>
                </li>
            </ul>
        </div>
        <div class="stage">
            <CompanyProfileCard
                v-if="result"
                :key="result.host"
                :name="result.name"
                :host="result.host"
                :logos="result.logos"
                :profile="result.profile"
            />
            <CompanyProfileCard
                v-else
                :name="SAMPLE_NAME"
                :host="SAMPLE_HOST"
                :profile="SAMPLE_PROFILE"
                :mark="SAMPLE_MARK"
                sample
            />
        </div>
        <!-- A grid item of its own, like the listing's: under the text once side by side.
             Unwrapped, so a slot hidden with AI off leaves no gap. -->
        <slot name="ai" />
    </div>
</template>

<style scoped>
form {
    margin-top: 1.5rem;
}

label {
    display: block;
    margin-bottom: 0.4rem;
    font-weight: 700;
}

/* The input fills a field drawn around it, so the field wears its focus ring. */
.inline-field:has(input:focus-visible) {
    outline: 2px solid var(--link);
    outline-offset: 2px;
}

input {
    flex: 1;
    min-width: 0;
    padding: 0.35rem 0;
    border: 0;
    background: none;
    color: var(--ink);
    font: inherit;
    outline: none;
}

.status {
    min-height: 1.6em;
    margin: 0.7rem 0 0;
    color: var(--ink-soft);
    font-size: 0.9375rem;
}

/* Takes no room until there's a message, so the AI box sits as close under the text as the listing's. */
.status:empty {
    min-height: 0;
    margin: 0;
}

.sources {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0.5rem 0 0;
    padding: 0;
    list-style: none;
}

.sources li {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.2rem 0.7rem;
    border: 1px solid var(--line);
    border-radius: 999px;
    color: var(--ink-soft);
    font-size: 0.875rem;
}

.sources small {
    color: var(--ink-faint);
    font-size: 0.75rem;
}

.sources .fa {
    font-size: 0.75rem;
}

.sources .pending .fa {
    animation: spin 0.9s linear infinite;
}

/* Still turning, so it reads as working, but slowly. */
@media (prefers-reduced-motion: reduce) {
    .sources .pending .fa {
        animation-duration: 3s;
    }
}

.sources .found {
    border-color: var(--accent);
    color: var(--ink);
}

.sources .found .fa {
    color: var(--accent);
}

.sources .error .fa {
    color: var(--warning);
}

@keyframes spin {
    to {
        transform: rotate(360deg);
    }
}

.notice {
    margin: 0.6rem 0 0;
    color: var(--ink-faint);
    font-size: 0.8125rem;
    line-height: 1.5;
}
</style>
