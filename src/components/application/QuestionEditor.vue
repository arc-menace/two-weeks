<template>
    <div v-if="fields" class="flex flex-col gap-3">
        <ChangedOutsideBar v-if="draft.changedOutside.value" @reload="draft.reload" />
        <div class="flex flex-col">
            <label :for="`${id}-question`" class="text-ink text-sm font-medium">{{
                $t('application.questionEditor.question')
            }}</label>
            <textarea
                :id="`${id}-question`"
                v-model="fields.question"
                class="tw-field text-ink placeholder:text-ink-faint bg-card mt-1.5 max-h-40 resize-none rounded-lg border-[1px] border-solid px-3 py-2 text-sm transition-colors"
                style="field-sizing: content; min-height: 2.5rem"
                :placeholder="$t('application.questionEditor.questionPlaceholder')"
                :maxlength="MAX_QUESTION_LENGTH"
            ></textarea>
        </div>
        <QuestionLimitControls
            :id="id"
            v-model:limit="fields.characterLimit"
            v-model:block="fields.blockOverLimit"
        />
        <QuestionAnswerField
            :id="`${id}-answer`"
            v-model="fields.answer"
            :limit="fields.characterLimit"
            :block="fields.blockOverLimit"
            :readonly="readonly"
            :rows="rows"
            :placeholder="$t('application.questionEditor.answerPlaceholder')"
        />
        <p v-if="draft.error.value" class="text-danger m-0 text-sm" role="alert">
            {{ draft.error.value }}
        </p>
    </div>
</template>

<script setup lang="ts">
// Saving lives in the draft, so the details pane and a resume tab can share this editor.
import type { QuestionDraft } from '../../composables/questionDraft'
import { MAX_QUESTION_LENGTH } from '../../shared/applicationQuestion'
import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import QuestionAnswerField from './QuestionAnswerField.vue'
import QuestionLimitControls from './QuestionLimitControls.vue'

const props = withDefaults(
    defineProps<{
        id: string
        draft: QuestionDraft
        /** The AI has the answer. */
        readonly?: boolean
        rows?: number
    }>(),
    { readonly: false, rows: 4 },
)

// A draft never changes identity under an editor, so its ref can be taken once.
const { fields } = props.draft
</script>
