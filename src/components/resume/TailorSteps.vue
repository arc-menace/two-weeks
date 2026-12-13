<template>
    <div class="border-line flex-none border-0 border-b-[1px] border-solid px-3 py-1.5 text-xs">
        <ol
            class="m-0 flex list-none flex-wrap items-center gap-x-4 gap-y-1 p-0"
            :aria-label="$t('resume.tailorSteps.label')"
        >
            <li
                v-for="(name, index) in TAILOR_STEPS"
                :key="name"
                class="flex items-center gap-1.5"
                :class="index === at ? 'text-ink' : index < at ? 'text-ink-soft' : 'text-ink-faint'"
                :aria-current="index === at ? 'step' : undefined"
            >
                <ProgressRing v-if="index === at" :size="12" :width="2" class="text-ai-text" />
                <IconCircleCheck
                    v-else-if="index < at"
                    class="text-ai-text h-3 w-3"
                    aria-hidden="true"
                />
                <IconCircle v-else class="h-3 w-3" aria-hidden="true" />
                {{ $t(LABELS[name]) }}
            </li>
        </ol>
        <!-- One live region for the step running, so a move reads that step rather than the list. -->
        <span class="sr-only" role="status">{{ $t(LABELS[step]) }}</span>
    </div>
</template>

<script setup lang="ts">
// "Tailor with AI"'s progress over the chat (sc-293): the steps done, the one running, the rest.
import { computed } from 'vue'
import IconCircle from '../../assets/icons/circle.svg?component'
import IconCircleCheck from '../../assets/icons/circle-check.svg?component'
import { TAILOR_STEPS, type TailorStep } from '../../composables/resumeTailor'
import type { MessageKey } from '../../i18n'
import ProgressRing from '../ui/ProgressRing.vue'

const props = defineProps<{ step: TailorStep }>()

const LABELS: Record<TailorStep, MessageKey> = {
    tailoring: 'resume.tailorSteps.tailoring',
    length: 'resume.tailorSteps.length',
    claims: 'resume.tailorSteps.claims',
}

const at = computed(() => TAILOR_STEPS.indexOf(props.step))
</script>
