<template>
    <div class="flex flex-col gap-4">
        <form :id="formId" class="flex flex-col gap-4" @submit.prevent="submit">
            <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
                <TextField
                    :id="`${idPrefix}-name`"
                    v-model="draft.name"
                    :label="$t('journal.awardForm.name')"
                    :placeholder="$t('journal.awardForm.namePlaceholder')"
                />
                <TextField
                    :id="`${idPrefix}-issuer`"
                    v-model="draft.issuer"
                    :label="$t('journal.awardForm.givenBy')"
                    :placeholder="$t('journal.awardForm.issuerPlaceholder')"
                />
            </div>
            <div class="flex flex-wrap items-end gap-4">
                <TextField
                    :id="`${idPrefix}-received`"
                    v-model="draft.receivedMonth"
                    :label="$t('journal.awardForm.received')"
                    type="month"
                    input-class="w-44"
                />
                <SelectField
                    v-if="!noWorkExperience"
                    :id="`${idPrefix}-experience`"
                    v-model="draft.workExperienceId"
                    :label="$t('journal.awardForm.workExperience')"
                    :options="experienceOptions"
                    class="min-w-64"
                />
            </div>
            <AutoGrowTextarea
                :id="`${idPrefix}-description`"
                v-model="draft.description"
                :label="$t('journal.awardForm.description')"
                :placeholder="$t('journal.awardForm.descriptionPlaceholder')"
                :hint="$t('journal.awardForm.markdownHint')"
                :max-rows="16"
            />
            <JournalTagInput
                :id="`${idPrefix}-tags`"
                v-model="draft.tags"
                :label="$t('journal.awardForm.tags')"
            />
        </form>
        <JournalFormButtons
            :form="formId"
            :saving="saving"
            :error="error"
            :problem="problem"
            :show-problem="false"
            @cancel="emit('cancel')"
        />
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import AutoGrowTextarea from '../ui/AutoGrowTextarea.vue'
import JournalFormButtons from './JournalFormButtons.vue'
import JournalTagInput from './JournalTagInput.vue'
import SelectField from '../ui/SelectField.vue'
import TextField from '../ui/TextField.vue'
import { t } from '../../i18n'
import { awardDraftProblem, type AwardDraft } from '../../drafts/journalDraft'
import { experienceLabel } from '../../shared/journal'
import { useJournalStore } from '../../store/journal'

const props = withDefaults(
    defineProps<{
        idPrefix: string
        saving?: boolean
        error?: string | null
        /** Hides the job it came from, for the interview's draft, which leaves it alone. */
        noWorkExperience?: boolean
    }>(),
    { saving: false, error: null, noWorkExperience: false },
)

const emit = defineEmits<{ save: []; cancel: [] }>()
const draft = defineModel<AwardDraft>({ required: true })
const journalStore = useJournalStore()

const experienceOptions = computed(() => [
    { value: '', label: t('common.none') },
    ...journalStore.workExperiences.map((e) => ({ value: e.id, label: experienceLabel(e) })),
])

const formId = computed(() => `${props.idPrefix}-form`)
const problem = computed(() => awardDraftProblem(draft.value))

function submit() {
    if (problem.value === null) emit('save')
}
</script>
