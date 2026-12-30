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
                    <p
                        class="truncate text-ink-soft"
                        :class="size === 'small' ? 'text-xs' : 'text-sm'"
                    >
                        {{ titleLine }}
                    </p>
                </div>
            </div>

            <div class="flex flex-col gap-1.5" :class="size === 'small' ? 'text-xs' : 'text-sm'">
                <InPlaySteps :in-play="inPlay" :now="now" :wrap="size === 'small'" />
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
// A company the user has an open application at in the current search: where that application
// stands and what is coming next.
import CompanyLogo from './CompanyLogo.vue'
import InPlaySteps from './InPlaySteps.vue'
import { CARD_LOOK, type CompanyCardSize } from '../../composables/companyLayout'
import { useCompanyOpen } from '../../composables/companyOpen'
import { useInPlayLabels } from '../../composables/inPlayLabels'
import type { Company } from '../../models'
import type { InPlay } from '../../shared/companyList'

const props = defineProps<{
    company: Company
    inPlay: InPlay
    /** Shared down from the page so every card places "now" identically. */
    now: Date
    size: CompanyCardSize
}>()

const LOGO: Record<CompanyCardSize, number> = { small: 36, medium: 48, large: 64 }

const { open, hint } = useCompanyOpen(() => props.company)
const { titleLine } = useInPlayLabels(props)
</script>
