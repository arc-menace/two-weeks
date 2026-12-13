<template>
    <div class="flex flex-col gap-4">
        <form :id="formId" class="flex flex-col gap-4" @submit.prevent="submit">
            <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
                <TextField
                    :id="`${idPrefix}-name`"
                    v-model="draft.name"
                    :label="$t('journal.certificationForm.name')"
                    :placeholder="$t('journal.certificationForm.namePlaceholder')"
                />
                <TextField
                    :id="`${idPrefix}-issuer`"
                    v-model="draft.issuer"
                    :label="$t('journal.certificationForm.issuer')"
                    :placeholder="$t('journal.certificationForm.issuerPlaceholder')"
                />
            </div>
            <div class="flex flex-wrap items-end gap-4">
                <TextField
                    :id="`${idPrefix}-issued`"
                    v-model="draft.issuedMonth"
                    :label="$t('journal.certificationForm.issued')"
                    type="month"
                    input-class="w-44"
                />
                <TextField
                    :id="`${idPrefix}-expires`"
                    v-model="draft.expiresMonth"
                    :label="$t('journal.certificationForm.expires')"
                    type="month"
                    input-class="w-44"
                    :min="draft.issuedMonth || undefined"
                />
            </div>
            <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
                <TextField
                    :id="`${idPrefix}-credential`"
                    v-model="draft.credentialId"
                    :label="$t('journal.certificationForm.credentialId')"
                />
                <TextField
                    :id="`${idPrefix}-url`"
                    v-model="draft.url"
                    :label="$t('journal.certificationForm.url')"
                    :placeholder="$t('journal.certificationForm.urlPlaceholder')"
                />
            </div>
            <AutoGrowTextarea
                :id="`${idPrefix}-description`"
                v-model="draft.description"
                :label="$t('journal.certificationForm.description')"
                :placeholder="$t('journal.certificationForm.descriptionPlaceholder')"
                :hint="$t('journal.certificationForm.markdownHint')"
                :max-rows="16"
            />
            <JournalTagInput
                :id="`${idPrefix}-tags`"
                v-model="draft.tags"
                :label="$t('journal.certificationForm.tags')"
            />
        </form>
        <JournalFormButtons
            :form="formId"
            :saving="saving"
            :error="error"
            :problem="problem"
            :show-problem="!!draft.name"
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
import { certificationDraftProblem, type CertificationDraft } from '../../drafts/journalDraft'

const props = withDefaults(
    defineProps<{ idPrefix: string; saving?: boolean; error?: string | null }>(),
    { saving: false, error: null },
)

const emit = defineEmits<{ save: []; cancel: [] }>()
const draft = defineModel<CertificationDraft>({ required: true })

const formId = computed(() => `${props.idPrefix}-form`)
const problem = computed(() => certificationDraftProblem(draft.value))

function submit() {
    if (problem.value === null) emit('save')
}
</script>
