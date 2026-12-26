<script setup lang="ts">
import { computed, ref } from 'vue'
import { useText } from '../../i18n'
import { LOCALES } from '../../i18n/locales'
import { RichText } from '../../i18n/RichText'
import {
    companyProfileFacts,
    JOB_BOARD_NAMES,
    SOCIAL_NETWORK_NAMES,
    SOCIAL_NETWORKS,
    type CompanyProfile,
    type JobsProfile,
    type ProfileFact,
} from '../../../../src/shared/companyProfile'
import { monogramInitials } from '../../../../src/shared/imageAsset'

// A company's profile laid out as the app's company page does. The facts are merged by the
// app's own companyProfileFacts, so a live result reads here as it would in the app.
const {
    name,
    host,
    profile,
    logos = [],
    mark,
    sample = false,
} = defineProps<{
    name: string
    host: string
    /** Addresses to try for the company's icon, best first. None, or all failing, leaves the
     *  initials, as in the app. */
    logos?: string[]
    /** A mark the site bundles (the sample's), shown outright: the load wait above is for
     *  fetched icons, and its event can fire before hydration and be missed. */
    mark?: string
    profile: CompanyProfile
    /** The invented example: its links go nowhere, so they aren't links. */
    sample?: boolean
}>()

const { t, locale } = useText()

// What the registries answer is in English whatever the page's language is; a screen reader has to
// be told. Left out where the page is English too.
const foundLang = computed(() => (sample || locale.value === 'en' ? undefined : 'en'))

// A registry's name carries its legal form, which the app's names don't: "Apple Inc." would
// read "AI".
const LEGAL_SUFFIX = /[\s,]+(?:inc|llc|ltd|limited|corp|corporation|co|company|plc|gmbh|ag|sa)\.?$/i

// The initials stay until an icon has loaded, so a slow or missing one never shows as broken.
const attempt = ref(0)
const logo = ref<'none' | 'small' | 'full'>('none')

function logoLoaded(event: Event) {
    // A favicon.ico is often 16px: shown at its own size, not stretched to fill the tile.
    logo.value = (event.target as HTMLImageElement).naturalWidth < 32 ? 'small' : 'full'
}

const initials = computed(() => monogramInitials(name.replace(LEGAL_SUFFIX, '')))
const tagline = computed(() => profile.site?.description ?? profile.wikidata?.description ?? null)
const summary = computed(() => profile.wikidata?.summary ?? profile.site?.about ?? null)
const facts = computed(() => companyProfileFacts(profile))
const jobs = computed(() => profile.jobs)

function jobsText({ count, remote, provider }: JobsProfile): string {
    const board = JOB_BOARD_NAMES[provider]
    const { openRoles, hiresThrough } = t.value.lookup.card
    return count === null ? hiresThrough({ board }) : openRoles({ count, remote, board })
}

// The app's facts are worded in English for its AI prompt; the label is translated by its name, and
// a head count is written again from its number.
function factValue(fact: ProfileFact): string {
    const { wikidata } = profile
    if (fact.label !== 'Employees' || fact.source !== 'wikidata' || !wikidata?.employees)
        return fact.value
    return t.value.lookup.card.employees({
        count: wikidata.employees.toLocaleString(LOCALES[locale.value].lang),
        asOf: wikidata.employeesAsOf,
    })
}

const links = computed(() =>
    SOCIAL_NETWORKS.flatMap((network) => {
        const url = profile.links[network]
        return url ? [{ label: SOCIAL_NETWORK_NAMES[network], url }] : []
    }),
)
const empty = computed(() => !tagline.value && !summary.value && !facts.value.length && !jobs.value)
</script>

<template>
    <article
        class="piece profile"
        role="figure"
        :aria-label="sample ? t.lookup.card.exampleLabel : t.lookup.card.liveLabel({ host })"
    >
        <header>
            <img v-if="mark" class="logo-mark avatar-mark" :src="mark" alt="" />
            <span v-else class="avatar" :class="{ logo: logo !== 'none' }" aria-hidden="true">
                <!-- No referrer: the company's site needn't learn which page asked for its icon. -->
                <img
                    v-if="logos[attempt]"
                    v-show="logo !== 'none'"
                    :key="attempt"
                    :class="logo"
                    :src="logos[attempt]"
                    alt=""
                    referrerpolicy="no-referrer"
                    @load="logoLoaded"
                    @error="attempt++"
                />
                <template v-if="logo === 'none'">{{ initials }}</template>
            </span>
            <p class="who">
                <strong>{{ name }}</strong>
                <span>{{ host }}</span>
            </p>
            <!-- Only a live lookup is marked: the sample needs no label to read as an example. -->
            <span v-if="!sample" class="kind">{{ t.lookup.card.live }}</span>
        </header>

        <p v-if="empty" class="none">{{ t.lookup.card.empty }}</p>

        <p v-if="tagline" class="tagline" :lang="foundLang">{{ tagline }}</p>
        <p v-if="summary" class="summary" :lang="foundLang">{{ summary }}</p>

        <dl v-if="facts.length">
            <div v-for="fact in facts" :key="fact.label">
                <dt>{{ t.lookup.card.facts[fact.label] }}</dt>
                <dd>
                    <span :lang="foundLang">{{ factValue(fact) }}</span>
                    {{ ' ' }}<span class="source">{{ t.lookup.card.sources[fact.source] }}</span>
                </dd>
            </div>
        </dl>

        <div v-if="jobs" class="jobs">
            <p class="roles">
                <RichText :text="jobsText(jobs)"
                    ><template #strong="{ text }"
                        ><strong>{{ text }}</strong></template
                    ></RichText
                >
            </p>
            <p v-if="jobs.departments.length" class="chips">
                <span class="chips-label">{{ t.lookup.card.teams }}</span>
                <span v-for="team in jobs.departments.slice(0, 6)" :key="team.name" class="chip">
                    {{ team.name }} <b>{{ team.count }}</b>
                </span>
            </p>
            <p v-if="jobs.locations.length" class="chips">
                <span class="chips-label">{{ t.lookup.card.where }}</span>
                <span v-for="place in jobs.locations.slice(0, 5)" :key="place.name" class="chip">
                    {{ place.name }} <b>{{ place.count }}</b>
                </span>
            </p>
        </div>

        <p v-if="links.length" class="links">
            <template v-for="link in links" :key="link.label">
                <span v-if="sample">{{ link.label }}</span>
                <a v-else :href="link.url" target="_blank" rel="noopener noreferrer"
                    >{{ link.label
                    }}<span class="visually-hidden">{{ ` ${t.lookup.card.newTab}` }}</span></a
                >
            </template>
        </p>
    </article>
</template>

<style scoped>
.profile {
    padding: 1.1rem 1.2rem;
    box-shadow: var(--shadow-lift);
    font-size: 0.875rem;
    line-height: 1.45;
    overflow-wrap: anywhere;
}

p {
    margin: 0;
}

header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
}

.avatar {
    display: grid;
    flex: none;
    place-items: center;
    width: 2.6rem;
    height: 2.6rem;
    border-radius: 10px;
    background: var(--monogram);
    color: #fff;
    font-size: 1rem;
    font-weight: 700;
}

/* The avatar's size; the mark fills its own square. */
.avatar-mark {
    width: 2.6rem;
    height: 2.6rem;
    border-radius: 10px;
}

/* Most marks are drawn for a light page, so the tile is white in both themes. */
.avatar.logo {
    overflow: hidden;
    border: 1px solid var(--line);
    background: #fff;
}

.avatar img.full {
    width: 100%;
    height: 100%;
    object-fit: contain;
}

.who {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
}

.who strong {
    font-size: 1.0625rem;
    font-weight: 650;
}

.who span {
    color: var(--ink-soft);
}

.kind {
    flex: none;
    padding: 0.1rem 0.6rem;
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--link);
    font-size: 0.75rem;
    font-weight: 650;
}

.none,
.tagline {
    margin-top: 0.9rem;
}

.none,
.summary {
    color: var(--ink-soft);
}

.summary {
    display: -webkit-box;
    margin-top: 0.4rem;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 4;
    line-clamp: 4;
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
    margin: 0;
}

.source {
    margin-inline-start: 0.25rem;
    color: var(--ink-faint);
    font-size: 0.6875rem;
    white-space: nowrap;
}

.jobs {
    margin-top: 0.9rem;
    padding-top: 0.8rem;
    border-top: 1px solid var(--line);
}

.chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
    margin-top: 0.45rem;
}

.chips-label {
    min-width: 3.5rem;
    color: var(--ink-soft);
}

.chip {
    padding: 0.1rem 0.6rem;
    border-radius: 999px;
    background: var(--surface);
    font-size: 0.8125rem;
}

.chip b {
    font-weight: 650;
}

.links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    margin-top: 0.8rem;
    color: var(--link);
}
</style>
