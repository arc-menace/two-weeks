<template>
    <div
        class="flex h-full min-h-0 w-full flex-col px-page-gap pt-page-top pb-page-gap"
        data-tour="companies-page"
    >
        <h1 class="sr-only">{{ $t('pages.companies.heading') }}</h1>

        <div v-if="researchStore.available" class="mb-4">
            <PageTabs v-model="tab" :tabs="tabs" />
        </div>

        <div v-if="tab === 'research' && researchStore.available" :class="SCROLLER">
            <CompanyResearchQueue />
        </div>

        <template v-else>
            <!-- Above the scroller, so it stays in reach at the bottom of a long list. One row
                 at any width: search first, + last, and the groups shrink to dropdowns between
                 them when it narrows (CompanyListControls). -->
            <div
                class="@container border-line flex items-center gap-3 border-0 border-b-[1px] border-solid pe-bar-gap pb-3 text-sm"
            >
                <input
                    v-model="search"
                    type="search"
                    :aria-label="$t('pages.companies.search')"
                    :placeholder="$t('pages.companies.search')"
                    class="tw-field text-ink placeholder:text-ink-faint bg-card h-9 w-56 min-w-28 shrink rounded-lg border-[1px] border-solid px-3 text-sm transition-colors"
                />
                <!-- Results change under the box as it is typed in, so their count is read out. -->
                <p class="sr-only" role="status">{{ searchStatus }}</p>

                <CompanyListControls
                    v-if="companies.length > 0"
                    v-model:show="view.show"
                    v-model:sort="view.sort"
                    :counts="counts"
                />
                <CompanyLayoutMenu v-if="companies.length > 0" v-model="layout" />

                <AppButton
                    variant="flat"
                    color="primary"
                    icon
                    density="comfortable"
                    :aria-label="$t('pages.companies.addCompany')"
                    :title="$t('pages.companies.addCompany')"
                    @click="adding = true"
                >
                    <IconPlus class="h-4 w-4" aria-hidden="true" />
                </AppButton>
            </div>

            <div :class="SCROLLER" data-tour="companies-list">
                <!-- A search is one ranked list: sections would put a weak match above the best one. -->
                <div v-if="searching && results.length > 0" :class="CONTAINER[layout]">
                    <component
                        :is="layout === 'list' ? CompanyRow : CompanyCard"
                        v-for="company in results"
                        :key="company.id"
                        :company="company"
                        :applications="applicationsAt(company)"
                        v-bind="sizeProp"
                    />
                </div>

                <div v-else-if="!searching && listedCount > 0" class="flex flex-col gap-6">
                    <section v-if="sections.inPlay.length > 0" aria-labelledby="companies-in-play">
                        <h2 id="companies-in-play" :class="HEADING">
                            {{ $t('pages.companies.inPlay') }}
                            <span class="text-ink-faint font-normal">
                                {{
                                    $t('pages.companies.inPlayCount', {
                                        count: sections.inPlay.length,
                                    })
                                }}
                            </span>
                        </h2>
                        <div ref="inPlayBox" :class="CONTAINER[layout]">
                            <component
                                :is="layout === 'list' ? CompanyInPlayRow : CompanyInPlayCard"
                                v-for="{ company, inPlay } in shownInPlay"
                                :key="company.id"
                                :company="company"
                                :in-play="inPlay"
                                :now="now"
                                v-bind="sizeProp"
                            />
                        </div>
                        <AppButton
                            v-if="sections.inPlay.length > IN_PLAY_LIMIT"
                            variant="tonal"
                            size="small"
                            class="mt-2"
                            @click="toggleInPlay"
                        >
                            {{
                                allInPlay
                                    ? $t('pages.companies.showFewer')
                                    : $t('pages.companies.showAll', {
                                          count: sections.inPlay.length,
                                      })
                            }}
                        </AppButton>
                    </section>

                    <section v-if="sections.applied.length > 0" aria-labelledby="companies-applied">
                        <h2 id="companies-applied" :class="HEADING">
                            {{ $t('pages.companies.otherApplications') }}
                            <span class="text-ink-faint font-normal">
                                {{ sections.applied.length }}
                            </span>
                        </h2>
                        <div :class="CONTAINER[layout]">
                            <component
                                :is="layout === 'list' ? CompanyRow : CompanyCard"
                                v-for="company in sections.applied"
                                :key="company.id"
                                :company="company"
                                :applications="applicationsAt(company)"
                                v-bind="sizeProp"
                            />
                        </div>
                    </section>

                    <section
                        v-if="sections.notApplied.length > 0"
                        aria-labelledby="companies-not-applied"
                    >
                        <h2 id="companies-not-applied" :class="HEADING">
                            {{ $t('pages.companies.noApplicationsYet') }}
                            <span class="text-ink-faint font-normal">
                                {{ sections.notApplied.length }}
                            </span>
                        </h2>
                        <div :class="CONTAINER.list">
                            <CompanyRow
                                v-for="company in sections.notApplied"
                                :key="company.id"
                                :company="company"
                            />
                        </div>
                    </section>
                </div>

                <p v-else class="py-12 text-center text-sm text-ink-soft">
                    {{ emptyText }}
                </p>
            </div>
        </template>

        <NewCompanyModal v-model="adding" @chosen="openCompany" />
    </div>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import CompanyCard from '../components/company/CompanyCard.vue'
import CompanyInPlayCard from '../components/company/CompanyInPlayCard.vue'
import CompanyInPlayRow from '../components/company/CompanyInPlayRow.vue'
import CompanyLayoutMenu from '../components/company/CompanyLayoutMenu.vue'
import CompanyListControls from '../components/company/CompanyListControls.vue'
import CompanyResearchQueue from '../components/company/CompanyResearchQueue.vue'
import CompanyRow from '../components/company/CompanyRow.vue'
import NewCompanyModal from '../components/company/NewCompanyModal.vue'
import { useCompanyLayout, type CompanyLayout } from '../composables/companyLayout'
import { useDevOptions } from '../composables/devTools'
import { useListExpand } from '../composables/listExpand'
import { useNow } from '../composables/now'
import { formatNumber, t } from '../i18n'
import type { Company } from '../models'
import {
    companyActivity,
    companySections,
    companyShowCounts,
    searchCompanies,
} from '../shared/companyList'
import { useApplicationStore } from '../store/applications'
import { useCompanyStore } from '../store/companies'
import { useJobSearchStore } from '../store/jobSearches'
import { useResearchStore } from '../store/research'
import { useUserStore } from '../store/user'
import AppButton from '../components/ui/AppButton.vue'
import IconPlus from '../assets/icons/plus.svg?component'
import PageTabs from '../components/ui/PageTabs.vue'

// Reaches into the page padding on the left and bottom, padding back what it takes, so the
// scroll box doesn't clip the cards' shadows flush with their edges (as ApplicationsPage does).
// The top padding is inside it, so the list scrolls up to the header's line, not short of it.
const SCROLLER =
    '-ms-page-gap ps-page-gap -mb-page-gap pt-3 pb-6 min-h-0 flex-1 overflow-y-auto pe-bar-gap'
// The list is the @container its rows drop columns by.
const CONTAINER: Record<CompanyLayout, string> = {
    small: 'grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3',
    medium: 'grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4',
    large: 'grid grid-cols-[repeat(auto-fill,minmax(min(400px,100%),1fr))] gap-4',
    list: '@container bg-card rounded-card shadow-card overflow-hidden',
}
const HEADING = 'mb-2 flex items-baseline gap-2 px-1 text-sm font-semibold'
// Two rows at most window widths: past that the highlight is a wall of its own.
const IN_PLAY_LIMIT = 6

const applicationStore = useApplicationStore()
const companyStore = useCompanyStore()
const jobSearchStore = useJobSearchStore()
const researchStore = useResearchStore()
const userStore = useUserStore()
void researchStore.watchJobs()

const route = useRoute()
const router = useRouter()
const now = useNow()

// In the url (`?tab=research`), so going back to the page lands on the same tab and other
// pages can link to it.
const tab = computed({
    get: () => (route.query.tab === 'research' ? 'research' : 'companies'),
    set: (value: string) =>
        void router.replace({ query: value === 'research' ? { tab: 'research' } : {} }),
})
/** Queued, running and ready to review. */
const activeJobs = computed(() => researchStore.jobs.filter((j) => j.state !== 'failed').length)
const tabs = computed(() => [
    { value: 'companies', label: t('pages.companies.tabs.companies') },
    {
        value: 'research',
        label: activeJobs.value
            ? t('pages.companies.tabs.researchCount', { count: activeJobs.value })
            : t('pages.companies.tabs.research'),
    },
])

const adding = ref(false)
const search = ref('')
const {
    expanded: allInPlay,
    drawn: allInPlayDrawn,
    toggle: toggleInPlay,
} = useListExpand(useTemplateRef<HTMLElement>('inPlayBox'), IN_PLAY_LIMIT)
const view = companyStore.listView
const layout = useCompanyLayout()
/** Rows have no size, and would put one on their button as an attribute. */
const sizeProp = computed(() => (layout.value === 'list' ? {} : { size: layout.value }))

const dev = useDevOptions(t('pages.companies.dev.title'), {
    empty: { toggle: t('pages.companies.dev.showEmpty') },
    add: { action: t('pages.companies.dev.openAdd'), run: () => (adding.value = true) },
})

const companies = computed(() => (dev.empty.value ? [] : companyStore.companies))

const activity = computed(() =>
    companyActivity(
        applicationStore.applicationTrackers,
        jobSearchStore.activeJobSearchId,
        userStore.autoCompleteStatuses,
        now.value,
    ),
)
const applicationsAt = (company: Company) => activity.value.get(company.id)?.applications ?? 0

const counts = computed(() => companyShowCounts(companies.value, activity.value))

// An empty box is no search at all, not one that matches nothing.
const searching = computed(() => search.value.trim().length > 0)
const results = computed(() =>
    searchCompanies(companies.value, search.value.trim(), activity.value, view),
)

const sections = computed(() => companySections(companies.value, activity.value, view))
const listedCount = computed(() => counts.value[view.show])
const shownInPlay = computed(() =>
    allInPlayDrawn.value ? sections.value.inPlay : sections.value.inPlay.slice(0, IN_PLAY_LIMIT),
)

const searchStatus = computed(() => {
    if (!searching.value) return ''
    const n = results.value.length
    return n ? t('pages.companies.found', { count: formatNumber(n) }, n) : emptyText.value
})

const emptyText = computed(() => {
    if (searching.value) return t('pages.companies.empty.noMatch', { query: search.value.trim() })
    if (companies.value.length === 0) return t('pages.companies.empty.none')
    return view.show === 'applied'
        ? t('pages.companies.empty.noneApplied')
        : t('pages.companies.empty.allApplied')
})

// A company created from the modal has nothing but a name, so the list is the
// wrong place to leave the user — the details page is where the rest of it
// (url, description, logo) gets filled in.
function openCompany(id: string) {
    void router.push(`/companies/${id}`)
}
</script>
