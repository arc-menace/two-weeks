<template>
    <section class="flex items-start gap-3" :aria-label="$t('application.overview.label')">
        <CompanyLogo v-if="company" :company="company" :size="44" class="mt-0.5" />
        <div class="min-w-0 flex-1">
            <div class="flex min-w-0 flex-wrap items-baseline gap-x-2">
                <button
                    v-if="company"
                    type="button"
                    class="text-ink min-w-0 cursor-pointer truncate border-0 bg-transparent p-0 text-base font-semibold hover:underline"
                    @click="router.push(`/companies/${company.id}`)"
                >
                    {{ company.name }}
                </button>
                <span v-else class="text-ink-faint text-base">{{
                    $t('application.overview.noCompany')
                }}</span>
                <a
                    v-if="company && companySiteHref"
                    :href="companySiteHref"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-ink-soft min-w-0 truncate text-sm no-underline hover:underline"
                >
                    {{ company.url }}
                </a>
                <span v-if="hirer" class="text-ink-soft truncate text-sm">{{
                    $t('application.overview.via', { name: hirer.name })
                }}</span>
            </div>

            <p v-if="facts.length" class="text-ink-soft mt-0.5 text-sm">{{ facts.join(' · ') }}</p>

            <p v-if="offerPay || listedPay" class="mt-1 text-sm">
                <template v-if="offerPay">
                    <span class="text-ink-soft">{{ $t('application.overview.offer') }}</span>
                    {{ offerPay }}
                </template>
                <template v-if="listedPay">
                    <span v-if="offerPay" class="text-ink-faint"> · </span>
                    <span class="text-ink-soft">{{
                        offerPay
                            ? $t('application.overview.listed')
                            : $t('application.overview.pay')
                    }}</span>
                    {{ listedPay }}
                </template>
            </p>
            <p v-if="benefits.length" class="mt-0.5 text-sm">
                <span class="text-ink-soft">{{ $t('application.overview.benefits') }}</span>
                {{ benefits.join(' · ') }}
            </p>

            <p v-if="origin.trim()" class="mt-0.5 text-sm">
                <span class="text-ink-soft">{{ $t('application.overview.origin') }}</span>
                {{ origin }}
            </p>

            <ul v-if="draft.skills.length" class="m-0 mt-2 flex list-none flex-wrap gap-1 p-0">
                <li v-for="skill in draft.skills" :key="skill.name">
                    <SkillChip :name="skill.name" :years="skill.years" at-least tone="neutral" />
                </li>
            </ul>
        </div>

        <AppButton variant="tonal" size="small" class="shrink-0" @click="emit('edit')">
            <IconPen class="me-1.5 h-3 w-3" aria-hidden="true" />
            {{ $t('application.overview.editDetails') }}
        </AppButton>
    </section>
</template>

<script setup lang="ts">
// The listing at a glance: company, where and how the job is, what it pays and
// what it asks for, read off the drafts so an unsaved edit shows at once. The
// form itself opens from "Edit details".
import { computed } from 'vue'
import { useRouter } from 'vue-router'

import CompanyLogo from '../company/CompanyLogo.vue'
import SkillChip from '../ui/SkillChip.vue'
import IconPen from '../../assets/icons/pen-to-square.svg?component'
import { formatEventDate } from '../../composables/eventDate'
import {
    compensationFromDraft,
    itemName,
    type CompensationDraft,
} from '../../drafts/compensationDraft'
import {
    showsContractLength,
    showsOnsiteDays,
    type JobListingDraft,
} from '../../drafts/jobListingDraft'
import { fromDateInputValue } from '../../drafts/statusDraft'
import { t } from '../../i18n'
import type { ApplicationTracker, Company } from '../../models'
import {
    expectedAnnual,
    hasStatedPay,
    payHeadline,
    summaryCompensation,
} from '../../shared/compensation'
import { toSiteUrl } from '../../shared/externalLink'
import {
    EMPLOYMENT_TYPES,
    ENGAGEMENT_TYPES,
    isValidTravelPercent,
    SENIORITY_LEVELS,
    WORKPLACE_TYPES,
} from '../../shared/jobListing'
import { useUserStore } from '../../store/user'
import AppButton from '../ui/AppButton.vue'

const props = defineProps<{
    tracker: ApplicationTracker
    draft: JobListingDraft
    payDraft: CompensationDraft
    /** As the user reads it, not as stored. */
    origin: string
    company: Company | null
    hirer: Company | null
    now: Date
}>()

const emit = defineEmits<{ edit: [] }>()

const router = useRouter()
const userStore = useUserStore()

// "acme.com" as an href is relative to the app; this makes it a real url.
const companySiteHref = computed(() => toSiteUrl(props.company?.url ?? null)?.href)

/** The known label, or the value itself: the columns are open text. */
function labelOf(known: readonly { value: string; label: string }[], value: string) {
    return value ? (known.find((o) => o.value === value)?.label ?? value) : null
}

const facts = computed(() => {
    const d = props.draft
    const out: string[] = []
    if (d.location.trim()) out.push(d.location.trim())
    const workplace = labelOf(WORKPLACE_TYPES, d.workplaceType)
    if (workplace) {
        const days = String(d.onsiteDaysPerWeek).trim()
        out.push(
            showsOnsiteDays(d) && days
                ? t('application.overview.onsiteDays', { workplace, count: days }, Number(days))
                : workplace,
        )
    }
    const employment = labelOf(EMPLOYMENT_TYPES, d.employmentType)
    if (employment) out.push(employment)
    const engagement = labelOf(ENGAGEMENT_TYPES, d.engagementType)
    if (engagement) {
        const months = String(d.contractLengthMonths).trim()
        out.push(
            showsContractLength(d) && months
                ? t(
                      'application.overview.contractMonths',
                      { engagement, count: months },
                      Number(months),
                  )
                : engagement,
        )
    }
    const seniority = labelOf(SENIORITY_LEVELS, d.seniority)
    if (seniority) out.push(seniority)
    const travel = String(d.travelPercent).trim()
    // The form flags an invalid draft; the overview skips it rather than show "Up to 150% travel".
    if (travel && isValidTravelPercent(Number(travel))) {
        // A stored range keeps its upper bound, so the figure is a ceiling.
        out.push(
            Number(travel) === 0
                ? t('application.overview.noTravel')
                : t('application.overview.travelUpTo', { percent: travel }),
        )
    }
    const posted = fromDateInputValue(d.datePosted)
    if (posted)
        out.push(t('application.overview.posted', { date: formatEventDate(posted, props.now) }))
    return out
})

function line(headline: { base: string | null; total: string | null }) {
    return [headline.base, headline.total].filter(Boolean).join(' · ') || null
}

/** The stated pay, with the estimate a save would cache. */
const listedPay = computed(() => {
    const pkg = compensationFromDraft(props.payDraft)
    if (!pkg || !hasStatedPay(pkg)) return null
    const expected = expectedAnnual(pkg)
    return line(
        payHeadline({
            ...pkg,
            estimatedAnnualMin: expected?.min ?? null,
            estimatedAnnualMax: expected?.max ?? null,
        }),
    )
})

/** The latest offer that has happened, as the card summarises it. */
const offerPay = computed(() => {
    const summary = summaryCompensation(props.tracker, userStore.autoCompleteStatuses, props.now)
    return summary?.source === 'offer' ? line(payHeadline(summary.compensation)) : null
})

const benefits = computed(() =>
    props.payDraft.items.filter((i) => i.category === 'benefit').map(itemName),
)
</script>
