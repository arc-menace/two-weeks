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
        <slot />
    </button>
</template>

<script setup lang="ts">
// A company as one line of a list: logo, name and the columns its caller adds. The caller sets the tracks.
import CompanyLogo from './CompanyLogo.vue'
import { useCompanyOpen } from '../../composables/companyOpen'
import type { Company } from '../../models'

const props = defineProps<{ company: Company }>()

const { open, hint } = useCompanyOpen(() => props.company)
</script>

<style scoped>
.company-row {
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
