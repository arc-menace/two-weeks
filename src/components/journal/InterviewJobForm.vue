<template>
    <form class="flex flex-col gap-4" @submit.prevent="submit">
        <TextField
            :id="`${idPrefix}-title`"
            v-model="draft.title"
            :label="$t('journal.interviewJobForm.title')"
            :placeholder="$t('journal.interviewJobForm.titlePlaceholder')"
        />
        <TextField
            :id="`${idPrefix}-company`"
            v-model="draft.companyName"
            :label="$t('journal.interviewJobForm.company')"
            :placeholder="$t('journal.interviewJobForm.companyPlaceholder')"
        />

        <div class="flex flex-wrap items-end gap-4">
            <TextField
                :id="`${idPrefix}-start`"
                v-model="draft.startMonth"
                :label="$t('journal.interviewJobForm.start')"
                type="month"
                input-class="w-44"
            />
            <TextField
                v-if="!draft.current"
                :id="`${idPrefix}-end`"
                v-model="draft.endMonth"
                :label="$t('journal.interviewJobForm.end')"
                type="month"
                input-class="w-44"
                :min="draft.startMonth || undefined"
            />
            <ToggleSwitch
                v-model="draft.current"
                :label="$t('journal.interviewJobForm.currentRole')"
                label-side="end"
                class="text-ink h-11"
            />
        </div>

        <AutoGrowTextarea
            :id="`${idPrefix}-description`"
            v-model="draft.description"
            :label="$t('journal.interviewJobForm.description')"
            :placeholder="$t('journal.interviewJobForm.descriptionPlaceholder')"
            :hint="$t('journal.interviewJobForm.markdownHint')"
        />

        <JournalTagInput
            :id="`${idPrefix}-tags`"
            v-model="draft.tags"
            :label="$t('journal.interviewJobForm.tags')"
        />

        <div class="flex flex-wrap items-center gap-2">
            <AppButton
                color="primary"
                size="small"
                type="submit"
                :loading="saving"
                :disabled="problem !== null"
            >
                {{ $t('common.save') }}
            </AppButton>
            <AppButton
                variant="text"
                size="small"
                type="button"
                :disabled="saving"
                @click="emit('cancel')"
            >
                {{ $t('common.cancel') }}
            </AppButton>
            <span v-if="error" role="alert" class="text-danger text-sm">{{ error }}</span>
            <span v-else-if="problem" class="text-ink-faint text-sm">{{ problem }}</span>
        </div>
    </form>
</template>

<script setup lang="ts">
// The job's own fields in the interview's draft panel. Like WorkExperienceForm,
// but the company is typed, since the interview has a name rather than a pick.
import { computed } from 'vue'

import AutoGrowTextarea from '../ui/AutoGrowTextarea.vue'
import JournalTagInput from './JournalTagInput.vue'
import TextField from '../ui/TextField.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import { interviewJobDraftProblem, type InterviewJobDraft } from '../../drafts/journalDraft'
import AppButton from '../ui/AppButton.vue'

withDefaults(defineProps<{ idPrefix: string; saving?: boolean; error?: string | null }>(), {
    saving: false,
    error: null,
})

const emit = defineEmits<{ save: []; cancel: [] }>()
const draft = defineModel<InterviewJobDraft>({ required: true })

const problem = computed(() => interviewJobDraftProblem(draft.value))

function submit() {
    if (problem.value === null) emit('save')
}
</script>
