<template>
    <div class="flex flex-wrap items-center gap-3">
        <!-- Ordered first so the status text, one element across every state, can stay the live region. -->
        <AppButton
            v-if="!job"
            class="order-first"
            data-tour="company-research"
            variant="tonal"
            size="small"
            color="ai"
            :loading="starting"
            @click="start"
        >
            {{
                company.researchedAt
                    ? $t('company.researchStatus.researchAgain')
                    : $t('company.researchStatus.research')
            }}
        </AppButton>
        <ProgressRing
            v-else-if="job.state === 'queued' || job.state === 'running'"
            class="text-ai-text order-first"
            :size="16"
            :width="2"
        />

        <!-- Research finishes in the background, so its outcome is announced when it lands. -->
        <span class="min-w-0" :class="statusClass" aria-live="polite">{{ statusText }}</span>

        <template v-if="job?.state === 'queued' || job?.state === 'running'">
            <AppButton variant="text" size="small" @click="researchStore.remove(job.id)">
                {{ $t('common.cancel') }}
            </AppButton>
            <AppButton variant="text" size="small" :to="RESEARCH_TAB">
                {{ $t('company.researchStatus.goToResearch') }}
            </AppButton>
        </template>

        <AppButton
            v-else-if="job?.state === 'ready'"
            variant="flat"
            color="primary"
            size="small"
            :disabled="blocked"
            :title="blocked ? $t('company.researchStatus.blocked') : undefined"
            @click="emit('review', job)"
        >
            {{ $t('company.researchStatus.review') }}
        </AppButton>

        <template v-else-if="job">
            <AppButton variant="tonal" size="small" color="ai" :loading="starting" @click="start">
                {{ $t('company.researchStatus.tryAgain') }}
            </AppButton>
            <AppButton variant="text" size="small" @click="researchStore.remove(job.id)">
                {{ $t('company.researchStatus.dismiss') }}
            </AppButton>
        </template>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import { ipcErrorMessage } from '../../composables/ipcError'
import { formatDate, t, tm } from '../../i18n'
import type { Company } from '../../models'
import type { ReadyResearchJob } from '../../shared/companyResearch'
import { useResearchStore } from '../../store/research'
import AppButton from '../ui/AppButton.vue'
import ProgressRing from '../ui/ProgressRing.vue'

/** `blocked` holds back Review while the page has unsaved edits a save would overwrite. */
const props = defineProps<{ company: Company; blocked?: boolean }>()
const emit = defineEmits<{ review: [job: ReadyResearchJob] }>()

const RESEARCH_TAB = { path: '/companies', query: { tab: 'research' } }

const researchStore = useResearchStore()
void researchStore.watchJobs()

const job = computed(() => researchStore.jobFor(props.company.id))
const starting = ref(false)
const startError = ref<string | null>(null)

const researched = computed(() => {
    const at = props.company.researchedAt
    if (!at) return ''
    return t('company.researchStatus.researched', { date: formatDate(at) })
})

const statusText = computed(() => {
    const current = job.value
    if (!current) return startError.value ?? researched.value
    if (current.state === 'queued') return t('company.researchStatus.waiting')
    if (current.state === 'running') return t('company.researchStatus.researching')
    if (current.state === 'ready') return t('company.researchStatus.ready')
    return tm(current.error)
})

const statusClass = computed(() => {
    const state = job.value?.state
    if (!state) return 'text-ink-faint text-xs'
    return state === 'queued' || state === 'running' || state === 'ready'
        ? 'text-ink-soft text-sm'
        : 'text-danger text-sm'
})

async function start() {
    starting.value = true
    startError.value = null
    try {
        await researchStore.research([props.company.id])
    } catch (err) {
        startError.value = ipcErrorMessage(err)
    } finally {
        starting.value = false
    }
}
</script>
