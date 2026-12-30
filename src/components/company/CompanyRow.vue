<template>
    <CompanyRowButton
        :company="company"
        class="facts-row"
        :class="{ 'facts-row--counted': applications !== undefined }"
    >
        <span class="text-ink-soft truncate">{{ summary }}</span>
        <span class="text-ink-soft flex items-center gap-1 text-xs">
            <template v-if="company.reviewsRating !== null">
                <IconStar class="h-3 w-3" aria-hidden="true" />
                <span class="sr-only">{{ $t('company.row.rated') }}</span>
                {{ formatRating(company.reviewsRating) }}
            </template>
        </span>
        <span class="row-roles text-ink-soft truncate text-end text-xs">{{ roles }}</span>
        <span v-if="applications !== undefined" class="text-ink-soft truncate text-end text-xs">
            {{ applicationCountLabel(applications) }}
        </span>
    </CompanyRowButton>
</template>

<script setup lang="ts">
// A company as one line: every company in the list layout, and in any layout one with no
// applications, as there is too little to say about it for a card.
import { computed } from 'vue'

import CompanyRowButton from './CompanyRowButton.vue'
import IconStar from '../../assets/icons/star.svg?component'
import type { Company } from '../../models'
import { applicationCountLabel, companySummary, openRolesLabel } from '../../shared/companyList'
import { formatRating } from '../../shared/companyRating'

const props = defineProps<{
    company: Company
    /** Applications there in any job search; left out where the section already says there are none. */
    applications?: number
}>()

const summary = computed(() => companySummary(props.company))
const roles = computed(() => openRolesLabel(props.company))
</script>

<style scoped>
/* Fixed tracks for the figures, so they line up down the list. */
.facts-row {
    grid-template-columns: 28px minmax(0, 1.2fr) minmax(0, 1.6fr) 2.75rem 6.5rem;
}

.facts-row--counted {
    grid-template-columns: 28px minmax(0, 1.2fr) minmax(0, 1.6fr) 2.75rem 6.5rem 7rem;
}

/* The page's list is the container. A third figure would leave the name no room. */
@container (width < 44rem) {
    .facts-row--counted {
        grid-template-columns: 28px minmax(0, 1.2fr) minmax(0, 1.6fr) 2.75rem 7rem;
    }

    .facts-row--counted .row-roles {
        display: none;
    }
}
</style>
