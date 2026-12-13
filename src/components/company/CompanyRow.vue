<template>
    <!-- Enter handled here, not left to the native click, so Ctrl/Cmd+Enter reliably reaches the website. -->
    <button
        type="button"
        class="company-row text-ink grid w-full cursor-pointer items-center gap-3 border-none bg-transparent px-4 py-2 text-start text-sm transition-colors"
        :title="hint"
        @click="open"
        @keydown.enter.self.prevent="open"
    >
        <CompanyLogo :company="company" :size="28" />
        <span class="truncate font-semibold">{{ company.name }}</span>
        <span class="text-ink-soft truncate">{{ summary }}</span>
        <span class="text-ink-soft flex items-center gap-1 text-xs">
            <template v-if="company.reviewsRating !== null">
                <IconStar class="h-3 w-3" aria-hidden="true" />
                <span class="sr-only">{{ $t('company.row.rated') }}</span>
                {{ formatRating(company.reviewsRating) }}
            </template>
        </span>
        <span class="text-ink-soft truncate text-end text-xs">{{ roles }}</span>
    </button>
</template>

<script setup lang="ts">
// A company with no applications, as one line: there is too little to say about it for a card.
import { computed } from 'vue'

import CompanyLogo from './CompanyLogo.vue'
import IconStar from '../../assets/icons/star.svg?component'
import { useCompanyOpen } from '../../composables/companyOpen'
import type { Company } from '../../models'
import { companySummary, openRolesLabel } from '../../shared/companyList'
import { formatRating } from '../../shared/companyRating'

const props = defineProps<{ company: Company }>()

const { open, hint } = useCompanyOpen(() => props.company)

const summary = computed(() => companySummary(props.company))
const roles = computed(() => openRolesLabel(props.company))
</script>

<style scoped>
/* Fixed tracks for the rating and roles, so they line up down the list. */
.company-row {
    grid-template-columns: 28px minmax(0, 1.2fr) minmax(0, 1.6fr) 2.75rem 6.5rem;
    font-family: inherit;
}

.company-row + .company-row {
    border-top: 1px solid var(--color-line);
}

.company-row:hover,
.company-row:focus-visible {
    background: var(--color-page);
}

/* Inset: the rows sit flush in a card that clips anything outside them. */
.company-row:focus-visible {
    outline-offset: -2px;
}
</style>
