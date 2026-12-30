<template>
    <CompanyRowButton :company="company" class="in-play-row">
        <span class="row-title text-ink-soft truncate">{{ titleLine }}</span>
        <InPlaySteps :in-play="inPlay" :now="now" />
    </CompanyRowButton>
</template>

<script setup lang="ts">
// An In play card's text as one line, for the list layout.
import CompanyRowButton from './CompanyRowButton.vue'
import InPlaySteps from './InPlaySteps.vue'
import { useInPlayLabels } from '../../composables/inPlayLabels'
import type { Company } from '../../models'
import type { InPlay } from '../../shared/companyList'

const props = defineProps<{ company: Company; inPlay: InPlay; now: Date }>()

const { titleLine } = useInPlayLabels(props)
</script>

<style scoped>
.in-play-row {
    grid-template-columns: 28px minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1.5fr) minmax(0, 1.2fr);
}

/* The page's list is the container. The steps are what the section is for, so the title goes first. */
@container (width < 50rem) {
    .in-play-row {
        grid-template-columns: 28px minmax(0, 1fr) minmax(0, 1.3fr) minmax(0, 1.2fr);
    }

    .row-title {
        display: none;
    }
}

/* Else the age, which doesn't shrink, would cut the status name short. */
@container (width < 44rem) {
    .in-play-row :deep(.in-play-since) {
        display: none;
    }
}
</style>
