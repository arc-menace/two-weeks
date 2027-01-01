<template>
    <PaneSection :title="$t('application.questionsSection.title')">
        <template #actions>
            <AppButton
                v-if="!adding"
                variant="tonal"
                size="small"
                :disabled="busy"
                @click="startAdding"
            >
                <IconPlus class="me-1.5 h-3 w-3" aria-hidden="true" />
                {{ $t('common.add') }}
            </AppButton>
        </template>

        <ul class="m-0 flex list-none flex-col gap-1 p-0">
            <li
                v-for="question in tracker.questions"
                :key="question.id"
                class="border-line rounded-lg border-[1px] border-solid"
            >
                <div class="flex items-start gap-2 px-3 py-2">
                    <button
                        type="button"
                        class="text-ink flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-0.5 border-0 bg-transparent p-0 text-start"
                        :aria-expanded="openIds.has(question.id)"
                        @click="toggle(question.id)"
                    >
                        <span class="w-full truncate text-sm font-medium">
                            {{ question.question }}
                        </span>
                        <span
                            v-if="!openIds.has(question.id)"
                            class="text-ink-soft w-full truncate text-xs"
                        >
                            {{
                                question.answer.trim() ||
                                $t('application.questionsSection.noAnswer')
                            }}
                        </span>
                    </button>
                    <span
                        class="mt-0.5 flex-none text-xs tabular-nums"
                        :class="
                            charactersOver(question.answer, question.characterLimit)
                                ? 'text-danger font-medium'
                                : 'text-ink-faint'
                        "
                    >
                        {{ countText(question) }}
                    </span>
                    <IconChevronDown
                        class="text-ink-faint mt-1 h-2.5 w-2.5 flex-none transition-transform"
                        :class="{ 'rotate-180': openIds.has(question.id) }"
                        aria-hidden="true"
                    />
                </div>
                <div
                    v-if="openIds.has(question.id) && drafts.get(question.id)"
                    class="flex flex-col gap-2 px-3 pb-3"
                >
                    <QuestionEditor
                        :id="`question-${question.id}`"
                        :draft="drafts.get(question.id)!"
                    />
                    <div class="flex flex-wrap items-center gap-1">
                        <AppButton
                            v-if="deviceStore.aiEnabled"
                            variant="tonal"
                            size="small"
                            color="ai"
                            @click="void openOnResumes(question)"
                        >
                            <IconSparkles class="me-1.5 h-3 w-3" aria-hidden="true" />
                            {{ $t('application.questionsSection.answerWithAi') }}
                        </AppButton>
                        <AppButton
                            icon
                            variant="text"
                            size="small"
                            color="error"
                            class="ms-auto"
                            :aria-label="$t('application.questionsSection.deleteQuestion')"
                            :title="$t('application.questionsSection.deleteQuestion')"
                            :disabled="busy"
                            @click="void remove(question)"
                        >
                            <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                        </AppButton>
                    </div>
                </div>
            </li>
        </ul>

        <p v-if="!tracker.questions.length && !adding" class="text-ink-faint m-0 text-sm">
            {{ $t('application.questionsSection.empty') }}
        </p>

        <form
            v-if="adding"
            class="border-line mt-1 flex flex-col gap-2 rounded-lg border-[1px] border-dashed px-3 py-2"
            @submit.prevent="void add()"
        >
            <label for="new-question" class="text-ink text-sm font-medium">{{
                $t('application.questionsSection.question')
            }}</label>
            <textarea
                id="new-question"
                ref="newInput"
                v-model="newQuestion"
                class="tw-field text-ink placeholder:text-ink-faint bg-card max-h-40 resize-none rounded-lg border-[1px] border-solid px-3 py-2 text-sm transition-colors"
                style="field-sizing: content; min-height: 2.5rem"
                :placeholder="$t('application.questionsSection.questionPlaceholder')"
                :maxlength="MAX_QUESTION_LENGTH"
                @keydown.enter.exact.prevent="void add()"
                @keydown.esc.prevent="stopAdding"
            ></textarea>
            <div class="flex justify-end gap-1">
                <AppButton variant="text" size="small" :disabled="busy" @click="stopAdding">
                    {{ $t('common.cancel') }}
                </AppButton>
                <AppButton
                    color="primary"
                    size="small"
                    type="submit"
                    :loading="busy"
                    :disabled="!newQuestion.trim()"
                >
                    {{ $t('common.add') }}
                </AppButton>
            </div>
        </form>
        <p v-if="error" class="text-danger mt-1 text-sm" role="alert">{{ error }}</p>
    </PaneSection>
</template>

<script setup lang="ts">
// An application's form questions and the user's answers (sc-429). Answers save as
// they are typed; the AI chat that helps write them is on the Resumes page.
import { nextTick, onBeforeUnmount, ref, shallowReactive, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import PaneSection from '../ui/PaneSection.vue'
import QuestionEditor from './QuestionEditor.vue'
import IconChevronDown from '../../assets/icons/chevron-down.svg?component'
import IconPlus from '../../assets/icons/plus.svg?component'
import IconSparkles from '../../assets/icons/wand-magic-sparkles.svg?component'
import IconTrash from '../../assets/icons/trash.svg?component'
import { createQuestionDraft, type QuestionDraft } from '../../composables/questionDraft'
import { ipcErrorMessage } from '../../composables/ipcError'
import type { ApplicationQuestion, ApplicationTracker } from '../../models'
import {
    charactersOver,
    countAgainstLimit,
    MAX_QUESTION_LENGTH,
} from '../../shared/applicationQuestion'
import { useApplicationStore } from '../../store/applications'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import AppButton from '../ui/AppButton.vue'

const props = defineProps<{ tracker: ApplicationTracker }>()

const applicationStore = useApplicationStore()
const deviceStore = useDeviceSettingsStore()
const router = useRouter()

const busy = ref(false)
const error = ref<string | null>(null)

/** Open questions' drafts, which save on their own and are disposed (saving) when closed. */
const drafts = shallowReactive(new Map<string, QuestionDraft>())
const openIds = shallowReactive(new Set<string>())

function open(id: string) {
    if (!drafts.has(id)) drafts.set(id, createQuestionDraft(props.tracker.id, id))
    openIds.add(id)
}

function close(id: string) {
    drafts.get(id)?.dispose()
    drafts.delete(id)
    openIds.delete(id)
}

const toggle = (id: string) => (openIds.has(id) ? close(id) : open(id))

function closeAll() {
    for (const id of [...openIds]) close(id)
}

watch(() => props.tracker.id, closeAll)
// A question deleted elsewhere takes its open editor with it.
watch(
    () => props.tracker.questions.map((q) => q.id),
    (ids) => {
        for (const id of [...openIds]) if (!ids.includes(id)) close(id)
    },
)
onBeforeUnmount(closeAll)

const countText = (q: ApplicationQuestion) => countAgainstLimit(q.answer, q.characterLimit)

const adding = ref(false)
const newQuestion = ref('')
const newInput = useTemplateRef<HTMLTextAreaElement>('newInput')

async function startAdding() {
    error.value = null
    newQuestion.value = ''
    adding.value = true
    await nextTick()
    newInput.value?.focus()
}

function stopAdding() {
    adding.value = false
}

async function run(action: () => Promise<unknown>) {
    if (busy.value) return false
    busy.value = true
    error.value = null
    try {
        await action()
        return true
    } catch (err) {
        error.value = ipcErrorMessage(err)
        return false
    } finally {
        busy.value = false
    }
}

async function add(): Promise<boolean> {
    const question = newQuestion.value.trim()
    if (!question) return false
    let id = ''
    const ok = await run(async () => {
        id = await applicationStore.createApplicationQuestion({
            applicationTrackerId: props.tracker.id,
            question,
        })
    })
    if (!ok) return false
    stopAdding()
    open(id)
    return true
}

async function remove(q: ApplicationQuestion) {
    // Undo brings back what was typed last. Once it is gone the watch above closes its editor.
    await drafts.get(q.id)?.flush()
    await run(() => applicationStore.deleteApplicationQuestion(props.tracker.id, q.id))
}

async function openOnResumes(q: ApplicationQuestion) {
    await drafts.get(q.id)?.flush()
    await router.push({ path: '/resumes', query: { openQuestion: q.id } })
}

/** A typed, unadded question counts as an edit for the tab's leave prompt. */
const dirty = ref(false)
watch([adding, newQuestion], () => (dirty.value = adding.value && !!newQuestion.value.trim()))

/** Adds the typed question for the leave prompt. True when there was none. */
const save = (): Promise<boolean> => (dirty.value ? add() : Promise.resolve(true))

defineExpose({ dirty, save, discard: stopAdding })
</script>
