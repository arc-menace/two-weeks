<template>
    <!-- Clicks taken on the card, so a click anywhere opens it, the heading's button among them (sc-662). -->
    <div
        class="tw-card-link bg-card rounded-card shadow-card text-ink w-full overflow-hidden text-start"
        @click="open"
    >
        <div class="flex flex-col" :class="CARD_LOOK[size].body">
            <div class="flex items-center gap-3">
                <CompanyLogo :company="company" :size="LOGO[size]" />

                <div class="min-w-0">
                    <h3 class="leading-snug font-semibold" :class="CARD_LOOK[size].name">
                        <!-- Enter taken on keydown, as a native click from Ctrl/Cmd+Enter isn't reliable. -->
                        <button
                            type="button"
                            class="tw-card-target block w-full truncate"
                            :title="hint"
                            @keydown.enter.prevent="open"
                        >
                            {{ company.name }}
                        </button>
                    </h3>
                    <p v-if="summary && size !== 'small'" class="truncate text-sm text-ink-soft">
                        {{ summary }}
                    </p>
                </div>
            </div>

            <p v-if="size === 'large' && tagline" class="text-ink-soft line-clamp-2 text-sm">
                {{ tagline }}
            </p>

            <div class="text-ink-soft flex items-center gap-3 text-xs whitespace-nowrap">
                <span v-if="company.reviewsRating !== null" class="flex items-center gap-1">
                    <IconStar class="h-3 w-3" aria-hidden="true" />
                    <span class="sr-only">{{ $t('company.card.rated') }}</span>
                    {{ formatRating(company.reviewsRating) }}
                </span>
                <span v-if="roles && size !== 'small'">{{ roles }}</span>
                <span class="ms-auto truncate">{{ applicationCountLabel(applications) }}</span>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
// One company in the companies page's grid.
import { computed } from 'vue'

import CompanyLogo from './CompanyLogo.vue'
import IconStar from '../../assets/icons/star.svg?component'
import { CARD_LOOK, type CompanyCardSize } from '../../composables/companyLayout'
import { useCompanyOpen } from '../../composables/companyOpen'
import type { Company } from '../../models'
import {
    applicationCountLabel,
    companySummary,
    companyTagline,
    openRolesLabel,
} from '../../shared/companyList'
import { formatRating } from '../../shared/companyRating'

const props = defineProps<{
    company: Company
    /** Applications there in any job search, as the company or the agency. */
    applications: number
    /** Small drops the summary and open roles, which don't fit; large adds the tagline. */
    size: CompanyCardSize
}>()

const LOGO: Record<CompanyCardSize, number> = { small: 32, medium: 40, large: 56 }

const { open, hint } = useCompanyOpen(() => props.company)

const summary = computed(() => companySummary(props.company))
const tagline = computed(() => companyTagline(props.company))
const roles = computed(() => openRolesLabel(props.company))
</script>
