<template>
    <div class="flex flex-col gap-4">
        <!-- The buttons sit outside the <form> (linked by `form`) so the slot can
             hold forms of its own; forms cannot nest. -->
        <form :id="formId" class="flex flex-col gap-4" @submit.prevent="submit">
            <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
                <TextField
                    :id="`${idPrefix}-title`"
                    v-model="draft.title"
                    :label="$t('journal.workExperienceForm.title')"
                    :placeholder="$t('journal.workExperienceForm.titlePlaceholder')"
                />
                <CompanyPicker
                    :id="`${idPrefix}-company`"
                    v-model="draft.companyId"
                    v-model:term="draft.newCompanyName"
                />
            </div>

            <div class="flex flex-wrap items-end gap-4">
                <TextField
                    :id="`${idPrefix}-start`"
                    v-model="draft.startMonth"
                    :label="$t('journal.workExperienceForm.start')"
                    type="month"
                    input-class="w-44"
                />
                <TextField
                    v-if="!draft.current"
                    :id="`${idPrefix}-end`"
                    v-model="draft.endMonth"
                    :label="$t('journal.workExperienceForm.end')"
                    type="month"
                    input-class="w-44"
                    :min="draft.startMonth || undefined"
                />
                <ToggleSwitch
                    v-model="draft.current"
                    :label="$t('journal.workExperienceForm.currentRole')"
                    label-side="end"
                    class="text-ink h-11"
                />
            </div>

            <AutoGrowTextarea
                :id="`${idPrefix}-description`"
                v-model="draft.description"
                :label="$t('journal.workExperienceForm.description')"
                :placeholder="$t('journal.workExperienceForm.descriptionPlaceholder')"
                :hint="$t('journal.workExperienceForm.markdownHint')"
            />

            <JournalTagInput
                :id="`${idPrefix}-tags`"
                v-model="draft.tags"
                :label="$t('journal.workExperienceForm.tags')"
            />
        </form>

        <!-- Anything saved along with the experience, shown above Save. -->
        <slot />

        <div class="flex flex-wrap items-center gap-2">
            <AppButton
                color="primary"
                size="small"
                type="submit"
                :form="formId"
                :loading="saving"
                :disabled="problem !== null || blocked !== null"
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
            <span v-else-if="problem && draft.title" class="text-ink-faint text-sm">
                {{ problem }}
            </span>
            <span v-else-if="blocked" class="text-ink-faint text-sm">{{ blocked }}</span>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import AutoGrowTextarea from '../ui/AutoGrowTextarea.vue'
import CompanyPicker from '../company/CompanyPicker.vue'
import JournalTagInput from './JournalTagInput.vue'
import TextField from '../ui/TextField.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import { experienceDraftProblem, type ExperienceDraft } from '../../drafts/journalDraft'
import AppButton from '../ui/AppButton.vue'

const props = withDefaults(
    defineProps<{
        idPrefix: string
        saving?: boolean
        error?: string | null
        /** Why Save is held back for something outside the form, or null. */
        blocked?: string | null
    }>(),
    { saving: false, error: null, blocked: null },
)

const emit = defineEmits<{ save: []; cancel: [] }>()
const draft = defineModel<ExperienceDraft>({ required: true })

const formId = computed(() => `${props.idPrefix}-form`)
const problem = computed(() => experienceDraftProblem(draft.value))

function submit() {
    if (problem.value === null && props.blocked === null) emit('save')
}
</script>
