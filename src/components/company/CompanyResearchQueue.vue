<template>
    <div class="flex flex-col gap-4">
        <div class="flex flex-wrap items-center gap-3">
            <AppButton
                variant="tonal"
                size="small"
                color="ai"
                :loading="starting"
                :disabled="unresearched.length === 0"
                @click="researchAll"
            >
                {{
                    $t('company.researchQueue.researchRemaining', {
                        count: formatNumber(unresearched.length),
                    })
                }}
            </AppButton>
            <span class="text-ink-faint text-xs">
                {{ startError ?? $t('company.researchQueue.hint') }}
            </span>
            <RouterLink
                to="/settings#ai"
                class="text-brand-600 ms-auto text-xs no-underline hover:underline"
            >
                {{ $t('company.researchQueue.modelSettings') }}
            </RouterLink>
        </div>

        <ul v-if="researchStore.jobs.length" class="m-0 flex list-none flex-col gap-2 p-0">
            <li
                v-for="job in researchStore.jobs"
                :key="job.id"
                class="bg-raised flex flex-wrap items-center gap-3 px-4 py-3"
                style="border-radius: var(--radius-card)"
            >
                <div class="flex min-w-0 flex-1 flex-col">
                    <RouterLink
                        :to="`/companies/${job.companyId}`"
                        class="text-ink truncate text-sm font-medium no-underline hover:underline"
                    >
                        {{ job.companyName }}
                    </RouterLink>
                    <span v-if="details(job)" class="text-ink-faint text-xs">
                        {{ details(job) }}
                    </span>
                </div>

                <template v-if="job.state === 'queued' || job.state === 'running'">
                    <ProgressRing
                        v-if="job.state === 'running'"
                        :size="16"
                        :width="2"
                        class="text-ai-text"
                    />
                    <span class="text-ink-soft text-sm">
                        {{
                            job.state === 'queued'
                                ? $t('company.researchQueue.waiting')
                                : $t('company.researchQueue.researching')
                        }}
                    </span>
                    <AppButton
                        variant="text"
                        size="small"
                        @click="showIfFailed(researchStore.remove(job.id))"
                    >
                        {{ $t('common.cancel') }}
                    </AppButton>
                </template>

                <template v-else-if="job.state === 'ready'">
                    <span class="text-ink-soft text-sm">{{
                        $t('company.researchQueue.ready')
                    }}</span>
                    <AppButton
                        variant="flat"
                        color="primary"
                        size="small"
                        @click="reviewModal?.open(job)"
                    >
                        {{ $t('company.researchQueue.review') }}
                    </AppButton>
                </template>

                <template v-else>
                    <span class="text-danger min-w-0 text-sm" role="alert">{{
                        tm(job.error)
                    }}</span>
                    <AppButton
                        variant="tonal"
                        size="small"
                        color="ai"
                        @click="retry(job.companyId)"
                    >
                        {{ $t('company.researchQueue.tryAgain') }}
                    </AppButton>
                    <AppButton
                        variant="text"
                        size="small"
                        @click="showIfFailed(researchStore.remove(job.id))"
                    >
                        {{ $t('company.researchQueue.dismiss') }}
                    </AppButton>
                </template>
            </li>
        </ul>

        <p v-else class="py-12 text-center text-sm text-ink-soft">
            {{ $t('company.researchQueue.empty') }}
        </p>

        <ResearchReviewModal ref="reviewModal" />
    </div>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'

import ResearchReviewModal from './ResearchReviewModal.vue'
import { showIfFailed } from '../../composables/failureNotice'
import { ipcErrorMessage } from '../../composables/ipcError'
import { formatNumber, numberFormatter, t, tm, type MessageKey } from '../../i18n'
import { useCompanyStore } from '../../store/companies'
import { useResearchStore } from '../../store/research'
import type { AiEffort } from '../../shared/ai'
import type { ResearchJob } from '../../shared/companyResearch'
import AppButton from '../ui/AppButton.vue'
import ProgressRing from '../ui/ProgressRing.vue'

const companyStore = useCompanyStore()
const researchStore = useResearchStore()
void researchStore.watchJobs()

const reviewModal = useTemplateRef<InstanceType<typeof ResearchReviewModal>>('reviewModal')

const starting = ref(false)
const startError = ref<string | null>(null)

/** Never researched, and not already in the list. */
const unresearched = computed(() =>
    companyStore.companies.filter((c) => !c.researchedAt && !researchStore.jobFor(c.id)),
)

async function start(ids: string[]) {
    starting.value = true
    startError.value = null
    try {
        await researchStore.research(ids)
    } catch (err) {
        startError.value = ipcErrorMessage(err)
    } finally {
        starting.value = false
    }
}

const EFFORT_NAMES: Record<AiEffort, MessageKey> = {
    low: 'company.researchQueue.effort.low',
    medium: 'company.researchQueue.effort.medium',
    high: 'company.researchQueue.effort.high',
    max: 'company.researchQueue.effort.max',
}

/** "Sonnet 5.5 · Low · 41K in, 2.3K out tokens", as much as is known yet. */
function details(job: ResearchJob) {
    const parts = [job.model, job.effort && t(EFFORT_NAMES[job.effort])]
    if (job.usage) {
        const tokens = numberFormatter({ notation: 'compact', maximumFractionDigits: 1 })
        parts.push(
            t('company.researchQueue.tokens', {
                input: tokens.format(job.usage.inputTokens),
                output: tokens.format(job.usage.outputTokens),
            }),
        )
    }
    return parts.filter(Boolean).join(' · ')
}

const researchAll = () => start(unresearched.value.map((c) => c.id))
const retry = (companyId: string) => start([companyId])
</script>
