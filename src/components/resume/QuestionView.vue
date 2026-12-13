<template>
    <section class="flex h-full min-h-0 flex-col" :aria-label="$t('resume.questionView.label')">
        <div
            class="border-line text-ink-soft flex min-h-10 flex-none items-center gap-2 border-0 border-b-[1px] border-solid px-3 py-1 text-xs"
        >
            <span class="min-w-0 flex-1 truncate" :title="applicationName">
                {{ applicationName }}
            </span>
            <span v-if="draft?.saving.value" role="status">{{ $t('common.saving') }}</span>
            <button
                v-if="chatOpen !== undefined"
                type="button"
                :title="$t('resume.questionView.aiChat')"
                :aria-label="$t('resume.questionView.aiChat')"
                :aria-pressed="chatOpen"
                class="text-ai-text flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-md border-0 transition-colors"
                :class="chatOpen ? 'bg-ai-100' : 'hover:bg-ai-50 bg-transparent'"
                @click="emit('toggleChat')"
            >
                <IconSparkles class="h-3 w-3" aria-hidden="true" />
            </button>
            <button
                v-if="tracker"
                type="button"
                :title="$t('resume.questionView.jobDescription')"
                :aria-label="$t('resume.questionView.jobDescription')"
                class="text-ink-soft hover:text-ink hover:bg-paper flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-md border-0 bg-transparent transition-colors"
                @click="emit('openListing', tracker.id)"
            >
                <IconBriefcase class="h-3 w-3" aria-hidden="true" />
            </button>
        </div>
        <p v-if="!draft?.fields.value" class="text-ink-faint m-0 p-6 text-center text-sm">
            {{ $t('resume.questionView.deleted') }}
        </p>
        <template v-else>
            <div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                <QuestionEditor
                    :id="`question-tab-${questionId}`"
                    class="max-w-3xl"
                    :draft="draft"
                    :readonly="chat?.status.value === 'replying'"
                    :rows="8"
                />
            </div>
            <ResumeChatPanel
                v-if="chat && chatOpen"
                :chat="chat"
                :wording="QUESTION_CHAT_WORDING"
                :quick-action="DRAFT_ANSWER"
                @hide="emit('toggleChat')"
            />
        </template>
    </section>
</template>

<script setup lang="ts">
// The draft and chat are owned by the tabs, not this view, so switching tabs keeps both.
import { computed } from 'vue'
import IconBriefcase from '../../assets/icons/briefcase.svg?component'
import IconSparkles from '../../assets/icons/wand-magic-sparkles.svg?component'
import {
    DRAFT_ANSWER,
    QUESTION_CHAT_WORDING,
    type QuestionChat,
} from '../../composables/questionChat'
import type { QuestionDraft } from '../../composables/questionDraft'
import { t } from '../../i18n'
import { useApplicationStore } from '../../store/applications'
import { useCompanyStore } from '../../store/companies'
import QuestionEditor from '../application/QuestionEditor.vue'
import ResumeChatPanel from './ResumeChatPanel.vue'

const props = defineProps<{
    questionId: string
    draft: QuestionDraft | undefined
    chat: QuestionChat | undefined
    /** Left out when AI features are off, which hides the chat and its button. */
    chatOpen?: boolean
}>()
const emit = defineEmits<{ toggleChat: []; openListing: [trackerId: string] }>()

const applicationStore = useApplicationStore()
const companyStore = useCompanyStore()

const tracker = computed(() =>
    applicationStore.applicationTrackers.find((t) =>
        t.questions.some((q) => q.id === props.questionId),
    ),
)

const applicationName = computed(() => {
    const listing = tracker.value?.jobListing
    if (!listing) return t('resume.questionView.label')
    const id = listing.company?.id
    const company = (
        companyStore.companies.find((c) => c.id === id) ?? listing.company
    )?.name.trim()
    const title = listing.jobTitle.trim() || t('resume.questionView.untitledApplication')
    return company ? t('resume.questionView.titleAtCompany', { title, company }) : title
})
</script>
