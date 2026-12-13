<template>
    <div class="flex flex-col gap-4">
        <form :id="formId" class="flex flex-col gap-4" @submit.prevent="submit">
            <TextField
                :id="`${idPrefix}-school`"
                v-model="draft.school"
                :label="$t('journal.educationForm.school')"
                :placeholder="$t('journal.educationForm.schoolPlaceholder')"
            />
            <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
                <TextField
                    :id="`${idPrefix}-degree`"
                    v-model="draft.degree"
                    :label="$t('journal.educationForm.degree')"
                    :placeholder="$t('journal.educationForm.degreePlaceholder')"
                />
                <TextField
                    :id="`${idPrefix}-field`"
                    v-model="draft.fieldOfStudy"
                    :label="$t('journal.educationForm.fieldOfStudy')"
                    :placeholder="$t('journal.educationForm.fieldOfStudyPlaceholder')"
                />
            </div>
            <div class="flex flex-wrap items-end gap-4">
                <TextField
                    :id="`${idPrefix}-start`"
                    v-model="draft.startMonth"
                    :label="$t('journal.educationForm.start')"
                    type="month"
                    input-class="w-44"
                />
                <TextField
                    :id="`${idPrefix}-end`"
                    v-model="draft.endMonth"
                    :label="
                        draft.didNotGraduate
                            ? $t('journal.educationForm.left')
                            : $t('journal.educationForm.end')
                    "
                    type="month"
                    input-class="w-44"
                    :min="draft.startMonth || undefined"
                />
                <TextField
                    :id="`${idPrefix}-gpa`"
                    v-model="draft.gpa"
                    :label="$t('journal.educationForm.gpa')"
                    :placeholder="$t('journal.educationForm.gpaPlaceholder')"
                    input-class="w-28"
                />
                <label class="text-ink flex h-11 items-center gap-2 text-sm">
                    <input
                        v-model="draft.didNotGraduate"
                        type="checkbox"
                        class="accent-brand-500"
                    />
                    {{ $t('journal.educationForm.didNotGraduate') }}
                </label>
            </div>
            <AutoGrowTextarea
                :id="`${idPrefix}-description`"
                v-model="draft.description"
                :label="$t('journal.educationForm.description')"
                :placeholder="$t('journal.educationForm.descriptionPlaceholder')"
                :hint="$t('journal.educationForm.markdownHint')"
                :max-rows="16"
            />
            <JournalTagInput
                :id="`${idPrefix}-tags`"
                v-model="draft.tags"
                :label="$t('journal.educationForm.tags')"
            />
        </form>
        <JournalFormButtons
            :form="formId"
            :saving="saving"
            :error="error"
            :problem="problem"
            :show-problem="!!draft.school"
            @cancel="emit('cancel')"
        />
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import AutoGrowTextarea from '../ui/AutoGrowTextarea.vue'
import JournalFormButtons from './JournalFormButtons.vue'
import JournalTagInput from './JournalTagInput.vue'
import TextField from '../ui/TextField.vue'
import { educationDraftProblem, type EducationDraft } from '../../drafts/journalDraft'

const props = withDefaults(
    defineProps<{ idPrefix: string; saving?: boolean; error?: string | null }>(),
    { saving: false, error: null },
)

const emit = defineEmits<{ save: []; cancel: [] }>()
const draft = defineModel<EducationDraft>({ required: true })

const formId = computed(() => `${props.idPrefix}-form`)
const problem = computed(() => educationDraftProblem(draft.value))

function submit() {
    if (problem.value === null) emit('save')
}
</script>
