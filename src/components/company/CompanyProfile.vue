<template>
    <section class="flex flex-col gap-4">
        <div class="flex flex-wrap items-center gap-3">
            <h2 class="text-ink-soft text-sm font-medium">{{ $t('company.profile.heading') }}</h2>
            <AppButton
                variant="tonal"
                size="small"
                :loading="loading"
                :disabled="!company.url"
                @click="emit('refresh')"
            >
                {{ profile ? $t('company.profile.refresh') : $t('company.profile.lookUp') }}
            </AppButton>
            <span class="text-ink-faint text-xs">{{ status }}</span>
        </div>

        <template v-if="profile || facts.length">
            <p v-if="tagline" class="text-ink text-sm">{{ tagline }}</p>
            <p v-if="summary" class="text-ink-soft text-sm whitespace-pre-line">{{ summary }}</p>

            <dl
                v-if="facts.length"
                class="m-0 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-sm"
            >
                <template v-for="fact in facts" :key="fact.label">
                    <dt class="text-ink-faint">{{ factName(fact.label) }}</dt>
                    <dd
                        class="text-ink m-0"
                        :title="
                            $t('company.profile.from', { source: t(SOURCE_NAMES[fact.source]) })
                        "
                    >
                        {{ fact.value }}
                        <a
                            v-if="fact.sourceUrl"
                            :href="fact.sourceUrl"
                            :title="fact.sourceTitle"
                            target="_blank"
                            rel="noopener noreferrer"
                            :class="LINK"
                            class="ms-1 text-xs"
                        >
                            {{ $t('company.profile.source') }}
                        </a>
                    </dd>
                </template>
            </dl>

            <div v-if="jobs" class="flex flex-col gap-2">
                <p class="text-ink text-sm">
                    <i18n-t scope="global" :keypath="jobsKey" :plural="jobs.count ?? 0" tag="span">
                        <template #count>{{ formatNumber(jobs.count ?? 0) }}</template>
                        <template #remote>{{ formatNumber(jobs.remote ?? 0) }}</template>
                        <template #board>
                            <a
                                :href="jobs.boardUrl"
                                target="_blank"
                                rel="noopener noreferrer"
                                :class="LINK"
                            >
                                {{ JOB_BOARD_NAMES[jobs.provider] }}
                            </a>
                        </template>
                    </i18n-t>
                    <span v-if="jobs.sampled" class="text-ink-faint">
                        ·
                        {{
                            $t('company.profile.jobs.sampled', {
                                count: formatNumber(jobs.sampled),
                            })
                        }}
                    </span>
                </p>
                <dl
                    v-if="jobs.departments.length || jobs.locations.length"
                    class="m-0 grid grid-cols-[max-content_1fr] items-baseline gap-x-4 gap-y-2 text-sm"
                >
                    <template v-if="jobs.departments.length">
                        <dt class="text-ink-faint">{{ $t('company.profile.jobs.teams') }}</dt>
                        <dd class="m-0">
                            <TagList :tags="jobs.departments.map((d) => `${d.name} ${d.count}`)" />
                        </dd>
                    </template>
                    <template v-if="jobs.locations.length">
                        <dt class="text-ink-faint">{{ $t('company.profile.jobs.where') }}</dt>
                        <dd class="m-0">
                            <TagList :tags="jobs.locations.map((l) => `${l.name} ${l.count}`)" />
                        </dd>
                    </template>
                </dl>
            </div>

            <ul
                v-if="links.length"
                class="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-sm"
            >
                <li v-for="link in links" :key="link.label">
                    <a :href="link.url" target="_blank" rel="noopener noreferrer" :class="LINK">
                        {{ link.label }}
                    </a>
                </li>
            </ul>

            <p v-if="missing.length" class="text-ink-faint text-xs">
                {{ $t('company.profile.nothingFound', { sources: formatList(missing, 'unit') }) }}
            </p>
        </template>
    </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import TagList from '../ui/TagList.vue'
import { formatDate, formatList, formatNumber, t, type MessageKey } from '../../i18n'
import type { Company } from '../../models'
import { companyTagline } from '../../shared/companyList'
import { toSiteUrl } from '../../shared/externalLink'
import {
    JOB_BOARD_NAMES,
    SOCIAL_NETWORK_NAMES,
    SOCIAL_NETWORKS,
    type ProfileSource,
} from '../../shared/companyProfile'
import { companyFacts, factName } from '../../shared/companyResearch'
import { useUserStore } from '../../store/user'
import AppButton from '../ui/AppButton.vue'

const props = defineProps<{ company: Company; loading: boolean; error: string | null }>()
const emit = defineEmits<{ refresh: [] }>()

const LINK = 'text-brand-600 no-underline hover:underline'

const SOURCE_NAMES: Record<ProfileSource | 'research', MessageKey> = {
    site: 'company.profile.sources.site',
    jobs: 'company.profile.sources.jobs',
    dns: 'company.profile.sources.dns',
    wikidata: 'company.profile.sources.wikidata',
    sec: 'company.profile.sources.sec',
    gleif: 'company.profile.sources.gleif',
    research: 'company.profile.sources.research',
}

const userStore = useUserStore()

const profile = computed(() => props.company.profile)
const facts = computed(() => companyFacts(props.company))
const jobs = computed(() => profile.value?.jobs ?? null)
const jobsKey = computed(() =>
    jobs.value?.count == null
        ? 'company.profile.jobs.hiresThrough'
        : jobs.value.remote
          ? 'company.profile.jobs.openRolesRemote'
          : 'company.profile.jobs.openRoles',
)
const tagline = computed(() => companyTagline(props.company))
const summary = computed(() => profile.value?.wikidata?.summary ?? profile.value?.site?.about)

const links = computed(() => {
    const found = profile.value?.links ?? {}
    const hidden = userStore.user?.hiddenProfileLinks ?? []
    const reviews = toSiteUrl(props.company.reviewsUrl)
    const out = SOCIAL_NETWORKS.filter((network) => !hidden.includes(network)).flatMap((network) =>
        found[network] && !(network === 'glassdoor' && reviews)
            ? [{ label: SOCIAL_NETWORK_NAMES[network], url: found[network] }]
            : [],
    )
    // The user's own reviews link wins over whatever the site linked to.
    if (reviews) {
        out.push({ label: t('company.profile.reviews'), url: reviews.href })
    } else if (!found.glassdoor && !hidden.includes('glassdoor')) {
        // Reviews have no free source, so the next best thing is a search one click away.
        const query = encodeURIComponent(props.company.name)
        out.push({
            label: 'Glassdoor',
            url: `https://www.glassdoor.com/Search/results.htm?keyword=${query}`,
        })
    }
    return out
})

/** Sources asked that had nothing. Errors and skips aren't listed: those say nothing about
 *  the company. */
const missing = computed(() => {
    const sources = profile.value?.sources
    if (!sources) return []
    return (['wikidata', 'jobs'] as const)
        .filter((source) => sources[source] === 'none')
        .map((source) =>
            t(source === 'jobs' ? 'company.profile.missingJobBoard' : SOURCE_NAMES[source]),
        )
})

const status = computed(() => {
    if (props.loading) return t('company.profile.status.loading')
    if (props.error) return props.error
    if (!props.company.url) return t('company.profile.status.noWebsite')
    if (profile.value?.platform)
        return t('company.profile.status.platform', { platform: profile.value.platform })
    const fetched = props.company.profileFetchedAt
    if (!fetched) return profile.value ? t('company.profile.status.outOfDate') : ''
    return t('company.profile.status.updated', { date: formatDate(fetched) })
})
</script>
