<template>
    <section
        :aria-label="$t('resume.validationPanel.label')"
        class="border-line bg-card shadow-card w-64 max-w-full flex-none overflow-auto border-0 border-s-[1px] border-solid px-3 py-2 text-sm"
    >
        <ul class="m-0 flex list-none flex-col gap-2.5 p-0">
            <li
                v-for="check in results"
                :key="check.id"
                class="flex items-start gap-2"
                :data-status="check.status"
            >
                <IconWarning
                    v-if="check.status === 'warn'"
                    class="text-warning mt-1 h-3.5 w-3.5 flex-none"
                    :aria-label="$t('resume.validationPanel.warning')"
                />
                <IconCheck
                    v-else-if="check.status === 'pass'"
                    class="text-brand-600 mt-1 h-3.5 w-3.5 flex-none"
                    :aria-label="$t('resume.validationPanel.passed')"
                />
                <IconMinus
                    v-else
                    class="text-ink-faint mt-1 h-3.5 w-3.5 flex-none"
                    :aria-label="$t('resume.validationPanel.skipped')"
                />
                <div class="min-w-0">
                    <div class="font-medium">{{ check.label }}</div>
                    <p class="text-ink-soft m-0 mt-0.5">{{ check.message }}</p>
                    <ul v-if="check.details.length" class="text-ink-soft m-0 mt-0.5 ps-5">
                        <li v-for="detail in check.details" :key="detail" class="break-words">
                            {{ detail }}
                        </li>
                    </ul>
                </div>
            </li>
        </ul>
        <p class="text-ink-soft mt-3 mb-0 text-xs">
            <RouterLink to="/settings#resume-checks" class="text-brand-600">
                {{ $t('resume.validationPanel.chooseChecks') }}
            </RouterLink>
        </p>
    </section>
</template>

<script setup lang="ts">
// The resume checks' results (sc-368), over the right of the preview's pages.
import IconCheck from '../../assets/icons/circle-check.svg?component'
import IconMinus from '../../assets/icons/circle-minus.svg?component'
import IconWarning from '../../assets/icons/triangle-exclamation.svg?component'
import type { ValidationResult } from '../../shared/resumeValidation'

defineProps<{ results: ValidationResult[] }>()
</script>
