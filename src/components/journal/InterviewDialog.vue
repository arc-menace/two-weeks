<template>
    <!-- Native <dialog> like NewCompanyModal. Escape and Close only hide it: the
         interview keeps running until Save changes, Discard or Cancel on the draft. -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto h-[min(48rem,90vh)] border-0 p-0 backdrop:bg-black/40"
        :class="shownCopy ? 'w-[min(84rem,95vw)]' : 'w-[min(46rem,92vw)]'"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        aria-labelledby="interview-title"
        @close="onClose"
    >
        <div class="flex h-full flex-col">
            <header
                class="border-line flex items-start gap-3 border-x-0 border-t-0 border-b-[1px] border-solid px-5 py-4"
            >
                <div class="min-w-0 flex-1">
                    <h2 id="interview-title" class="truncate text-lg font-semibold">
                        {{ heading }}
                    </h2>
                </div>
                <AiTraceToggle class="mt-0.5" />
                <button
                    type="button"
                    class="text-ink-soft hover:text-ink -me-1 cursor-pointer rounded-md border-0 bg-transparent p-1.5"
                    :aria-label="$t('journal.interviewDialog.hideLabel')"
                    :title="
                        running
                            ? $t('journal.interviewDialog.hideRunning')
                            : $t('journal.interviewDialog.hide')
                    "
                    @click="close"
                >
                    <IconXmark class="h-4 w-4" aria-hidden="true" />
                </button>
            </header>

            <div class="border-line border-x-0 border-t-0 border-b-[1px] border-solid px-5 py-3">
                <div class="flex flex-wrap items-end gap-3">
                    <template v-if="running">
                        <span class="text-ink-soft self-center text-sm">
                            {{ [startedWith, usageText(usage)].filter(Boolean).join(' · ') }}
                        </span>
                        <span class="flex-1" />
                        <span
                            v-if="workingCopy && applyHint"
                            class="text-ink-faint self-center text-xs"
                        >
                            {{ applyHint }}
                        </span>
                        <AppButton
                            v-if="workingCopy"
                            variant="flat"
                            color="primary"
                            :disabled="!canApply"
                            @click="apply"
                        >
                            {{ $t('journal.interviewDialog.saveChanges') }}
                        </AppButton>
                    </template>
                    <template v-else>
                        <AiModelsError v-if="deviceStore.aiModelsError" class="mb-1" />
                        <div v-else class="flex">
                            <SelectField
                                id="interview-model"
                                v-model="model"
                                :label="$t('journal.interviewDialog.model')"
                                :options="modelOptions"
                                class="w-40"
                            />
                            <Transition name="tw-reveal-inline">
                                <div v-if="modelSupportsEffort" class="ms-3 w-32 flex-none">
                                    <SelectField
                                        id="interview-effort"
                                        v-model="effort"
                                        :label="$t('journal.interviewDialog.thinking')"
                                        :options="effortOptions"
                                        class="w-32"
                                    />
                                </div>
                            </Transition>
                        </div>
                        <span v-if="usage" class="text-ink-soft mb-2.5 text-sm">
                            {{
                                $t('journal.interviewDialog.thisInterview', {
                                    usage: usageText(usage),
                                })
                            }}
                        </span>
                        <span class="flex-1" />
                        <span v-if="workingCopy && applyHint" class="text-ink-faint mb-2.5 text-xs">
                            {{ applyHint }}
                        </span>
                        <AppButton
                            v-if="workingCopy"
                            variant="flat"
                            color="primary"
                            class="mb-1"
                            :disabled="!canApply"
                            @click="apply"
                        >
                            {{ $t('journal.interviewDialog.saveChanges') }}
                        </AppButton>
                        <AppButton
                            variant="tonal"
                            color="ai"
                            class="mb-1"
                            :disabled="!taskModel || held"
                            @click="begin"
                        >
                            {{
                                status === 'idle'
                                    ? $t('journal.interviewDialog.startInterview')
                                    : $t('journal.interviewDialog.startOver')
                            }}
                        </AppButton>
                    </template>
                </div>
                <LimitedModelNote
                    v-if="!running && !deviceStore.aiModelsError"
                    class="mt-3"
                    :model="taskModel"
                />
            </div>

            <!-- The split is a share, so it holds as the window resizes; the script keeps both panes usable. -->
            <div ref="panes" class="flex min-h-0 flex-1 [overflow-wrap:anywhere]">
                <InterviewDraftPanel
                    v-if="shownCopy"
                    v-model:editing="panelEditing"
                    class="border-line flex-none border-y-0 border-s-0 border-e-[1px] border-solid"
                    :style="{ width: panesWidth ? `${panelWidth}px` : '50%' }"
                    :kind="target.kind"
                    :working-copy="shownCopy"
                    :changed="changed"
                    :locked="status === 'replying'"
                    :reviewing="saved"
                    :submit-edit="interview.edit"
                    :submit-error="error"
                />
                <!-- No width of its own: it straddles the panel's border. -->
                <ResizeHandle
                    v-if="shownCopy"
                    v-model="panelWidth"
                    :label="$t('journal.interviewDialog.resize')"
                    grows="right"
                    :min="paneMin"
                    :max="panesWidth - paneMin"
                    :default-size="Math.round(panesWidth / 2)"
                    class="relative z-20 -mx-1 w-2"
                />
                <div class="relative flex min-w-0 flex-1 flex-col">
                    <button
                        v-if="messages.length"
                        type="button"
                        class="text-ink-soft hover:text-ink bg-raised absolute top-2 right-5 z-10 cursor-pointer rounded-md border-0 p-1.5"
                        :aria-label="copyLabel"
                        :title="copyLabel"
                        @click="copyTranscript"
                    >
                        <IconCheck
                            v-if="copied === 'copied'"
                            class="h-3.5 w-3.5"
                            aria-hidden="true"
                        />
                        <IconCopy v-else class="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <div
                        ref="scroller"
                        role="region"
                        :aria-label="$t('journal.interviewDialog.conversation')"
                        class="me-page-gap flex flex-1 flex-col gap-3 overflow-y-auto pt-10 pe-3 pb-4 ps-5"
                        @scroll="onScroll"
                    >
                        <p
                            v-if="status === 'idle' && !fullAiMessagesShown"
                            class="text-ink-soft m-auto max-w-md text-center text-sm"
                        >
                            {{ $t('journal.interviewDialog.idleHint') }}
                        </p>

                        <AiTraceView v-if="fullAiMessagesShown" :sessions="traced" />
                        <ChatMessages
                            :messages="bubbles"
                            :replying="status === 'replying'"
                            :failed="!!error"
                        >
                            <template #reply="{ message }">
                                <span v-if="message.usage" class="text-ink-faint px-1 text-xs">
                                    {{ usageText(message.usage) }}
                                </span>
                            </template>
                        </ChatMessages>

                        <p
                            v-if="status === 'replying'"
                            class="text-ink-faint m-0 flex items-center gap-2 text-sm"
                            role="status"
                        >
                            <ProgressRing
                                :size="14"
                                :width="2"
                                class="text-ai-text"
                                :aria-label="$t('journal.interviewDialog.replyingLabel')"
                            />
                            <template v-if="updating">
                                {{ $t('journal.interviewDialog.updatingDraft') }}
                            </template>
                            <template v-else-if="messages.at(-1)?.role !== 'assistant'">
                                {{ $t('journal.interviewDialog.thinkingStatus') }}
                            </template>
                        </p>

                        <p v-if="error" class="text-danger text-sm" role="alert">{{ error }}</p>
                        <!-- The old CLI may not see the new login, so the next answer carries on in a new session. -->
                        <AiChatSignIn v-if="signInNeeded" @signed-in="interview.stop()" />
                    </div>

                    <form
                        class="border-line flex items-end gap-2 border-x-0 border-t-[1px] border-b-0 border-solid px-5 py-3"
                        @submit.prevent="submit"
                    >
                        <label for="interview-reply" class="sr-only">
                            {{ $t('journal.interviewDialog.yourAnswer') }}
                        </label>
                        <div class="flex min-w-0 flex-1 flex-col gap-1">
                            <ChatInput
                                id="interview-reply"
                                ref="input"
                                v-model="reply"
                                :placeholder="placeholder"
                                :disabled="!canReply && !unsent()"
                                :maxlength="MAX_INTERVIEW_MESSAGE_LENGTH"
                                aria-describedby="interview-reply-count"
                                @send="submit"
                            />
                            <p v-if="panelEditing" class="text-ink-faint m-0 text-xs">
                                {{ $t('journal.interviewDialog.finishEditFirst') }}
                            </p>
                            <p
                                v-if="nearLimit"
                                id="interview-reply-count"
                                class="text-ink-faint m-0 self-end text-xs"
                            >
                                {{
                                    $t('journal.interviewDialog.characterCount', {
                                        count: formatNumber(reply.length),
                                        max: formatNumber(MAX_INTERVIEW_MESSAGE_LENGTH),
                                    })
                                }}
                            </p>
                        </div>
                        <AppButton
                            variant="tonal"
                            color="ai"
                            type="submit"
                            class="mb-0.5"
                            :disabled="!canReply || status === 'replying' || held || !reply.trim()"
                        >
                            {{ $t('journal.interviewDialog.send') }}
                        </AppButton>
                    </form>
                </div>
            </div>
        </div>
    </dialog>
</template>

<script setup lang="ts">
import {
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    shallowRef,
    useTemplateRef,
    watch,
} from 'vue'

import InterviewDraftPanel from './InterviewDraftPanel.vue'
import AiTraceToggle from '../dev/AiTraceToggle.vue'
import AiTraceView from '../dev/AiTraceView.vue'
import ChatInput from '../ui/ChatInput.vue'
import ChatMessages from '../ui/ChatMessages.vue'
import AiModelsError from '../ui/AiModelsError.vue'
import AiChatSignIn from '../ui/AiChatSignIn.vue'
import LimitedModelNote from '../ui/LimitedModelNote.vue'
import ResizeHandle from '../ui/ResizeHandle.vue'
import SelectField from '../ui/SelectField.vue'
import IconCheck from '../../assets/icons/check.svg?component'
import IconCopy from '../../assets/icons/copy.svg?component'
import IconXmark from '../../assets/icons/xmark.svg?component'
import { formatNumber, t } from '../../i18n'
import { afterFade } from '../../composables/afterFade'
import { fullAiMessagesShown, useChatTrace } from '../../composables/aiTrace'
import { usageText } from '../../composables/aiUsage'
import { usePinnedScroll } from '../../composables/chatScroll'
import type { Interview, InterviewOptions } from '../../composables/interview'
import { savedItemName } from '../../composables/journalInterview'
import { useTaskModelPicker } from '../../composables/taskModelPicker'
import { trackUnsavedEdit } from '../../composables/unsavedEdits'
import {
    AI_EFFORTS,
    isAiEffort,
    isSectionInterviewKind,
    MAX_INTERVIEW_MESSAGE_LENGTH,
    type InterviewForm,
    type InterviewSubjects,
    type InterviewTarget,
    type InterviewWorkingCopy,
    transcriptText,
} from '../../shared/ai'
import { INTERVIEW_TASKS } from '../../shared/aiPrompts'
import { sameCompanyName } from '../../shared/companyName'
import { experienceLabel } from '../../shared/journal'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import AppButton from '../ui/AppButton.vue'
import ProgressRing from '../ui/ProgressRing.vue'

/**
 * What it is about: a saved item, which main reads itself, a new item's form so far
 * (`draft`, with a null id), or a section.
 */
const props = defineProps<{
    interview: Interview
    target: InterviewTarget
    draft?: InterviewForm
    /** Why the result can't be applied yet, from outside the dialog. */
    applyBlocked?: string | null
}>()
/** The working copy as it stands; the caller saves it or fills its form from it. */
const emit = defineEmits<{ apply: [workingCopy: InterviewWorkingCopy] }>()
const open = defineModel<boolean>({ required: true })

const deviceStore = useDeviceSettingsStore()
// The interview object never changes identity, so its refs can be taken once.
const { status, messages, workingCopy, changed, error, signInNeeded, updating, usage, sessionIds } =
    props.interview

const { traced, bubbles, growth: traceGrowth } = useChatTrace(sessionIds, messages)

const running = computed(() => status.value === 'replying' || status.value === 'waiting')
/** A paused interview takes a reply too: it starts a new session with the transcript. */
const canReply = computed(() => running.value || status.value === 'paused')

if (!deviceStore.aiProviders.length) void deviceStore.loadAiProviders()

const {
    taskModel,
    modelOptions,
    model,
    effort,
    supportsEffort: modelSupportsEffort,
} = useTaskModelPicker(() => INTERVIEW_TASKS[props.target.kind])
const effortOptions = computed(() =>
    AI_EFFORTS.map((e) => ({ value: e, label: t(`journal.interviewDialog.effort.${e}`) })),
)

// What the running session was started with; the pickers may have moved since.
const startedWith = ref('')

/** The chosen model and the item, form or section, noting what the session runs with. */
function sessionOptions(): InterviewOptions | null {
    const chosen = taskModel.value
    if (!chosen) return null
    const level = effort.value
    startedWith.value =
        modelSupportsEffort.value && isAiEffort(level)
            ? [chosen.label, t(`journal.interviewDialog.effortThinking.${level}`)].join(' · ')
            : chosen.label
    void pin()
    const base = { model: chosen.id, effort: effort.value }
    const { kind, id } = props.target
    if (id !== null) return { ...base, target: { kind, id } }
    if (isSectionInterviewKind(kind)) return { ...base, target: { kind, id: null } }
    return { ...base, target: { kind, id: null }, draft: props.draft! }
}

/** Starts from what is saved: a saved item, or a section. */
const saved = computed(() => props.target.id !== null || isSectionInterviewKind(props.target.kind))

/** A form sync is in flight: a send or resume now would race its transcript write. */
const syncing = ref(false)

// The form only changes while hidden, so a company picked there reaches the draft before the next fill.
watch(
    [open, status],
    async () => {
        const draft = props.draft
        const copy = workingCopy.value
        if (props.target.kind !== 'job' || props.target.id) return
        if (!open.value || !draft || !copy?.subject || syncing.value) return
        if (status.value === 'replying') return
        const job = copy.subject as InterviewSubjects['job']
        if (sameCompanyName((draft as InterviewSubjects['job']).companyName, job.companyName))
            return
        syncing.value = true
        await props.interview.syncForm(draft)
        syncing.value = false
    },
    { immediate: true },
)

function begin() {
    const options = sessionOptions()
    if (options) void props.interview.start(options)
}

function resumeWith(message: string) {
    const options = sessionOptions()
    return options ? props.interview.resume(options, { message }) : Promise.resolve(false)
}

/** Names the item once it has a name: the saved one, or the form so far. */
const heading = computed(() => {
    const { kind, id } = props.target
    if (isSectionInterviewKind(kind)) return t('journal.interviewDialog.headingOutsideWork')
    if (kind === 'job') {
        const saved = savedItemName(props.target)
        if (saved) return t('journal.interviewDialog.heading', { job: saved })
        const form = props.draft as InterviewSubjects['job'] | undefined
        const title = form?.title.trim()
        if (!title) return t('journal.interviewDialog.headingUntitled')
        const companyName = form?.companyName?.trim()
        const job = experienceLabel({ title, company: companyName ? { name: companyName } : null })
        return t('journal.interviewDialog.heading', { job })
    }
    const item =
        id !== null
            ? savedItemName(props.target)
            : kind === 'education'
              ? (props.draft as InterviewSubjects['education'] | undefined)?.school
              : (props.draft as InterviewSubjects['award'] | undefined)?.name
    return item?.trim()
        ? t('journal.interviewDialog.headingItem', { item: item.trim() })
        : t('journal.interviewDialog.headingUntitled')
})
/** A form is open in the panel: the next message waits for it. */
const panelEditing = ref(false)
/** The next message, fill or resume waits for an open edit or a form sync. */
const held = computed(() => panelEditing.value || syncing.value)

/** Why the draft can't be saved yet: the field its kind can't save without is empty. */
const missing = computed(() => {
    const subject = workingCopy.value?.subject
    if (!subject) return ''
    if ('title' in subject && !subject.title) return t('journal.interviewDialog.applyHint.noTitle')
    if ('school' in subject && !subject.school)
        return t('journal.interviewDialog.applyHint.noSchool')
    if ('name' in subject && !subject.name) return t('journal.interviewDialog.applyHint.noName')
    return ''
})
const canApply = computed(
    () =>
        !!workingCopy.value &&
        !missing.value &&
        status.value !== 'replying' &&
        !held.value &&
        !props.applyBlocked,
)
const applyHint = computed(() => {
    if (missing.value) return missing.value
    if (status.value === 'replying') return t('journal.interviewDialog.applyHint.waitForReply')
    if (props.applyBlocked) return props.applyBlocked
    return ''
})
function apply() {
    if (workingCopy.value) emit('apply', workingCopy.value)
}

const placeholder = computed(() => {
    if (status.value === 'waiting') return t('journal.interviewDialog.placeholder.waiting')
    if (status.value === 'paused') return t('journal.interviewDialog.placeholder.paused')
    if (status.value === 'replying') return t('journal.interviewDialog.placeholder.replying')
    return t('journal.interviewDialog.placeholder.idle')
})

const copied = ref<'copied' | 'failed' | null>(null)
const copyLabel = computed(() =>
    copied.value === 'copied'
        ? t('journal.interviewDialog.copied')
        : copied.value === 'failed'
          ? t('journal.interviewDialog.copyFailed')
          : t('journal.interviewDialog.copyTranscript'),
)
let copiedTimer: ReturnType<typeof setTimeout> | undefined

async function copyTranscript() {
    try {
        await navigator.clipboard.writeText(transcriptText(messages.value))
        copied.value = 'copied'
    } catch {
        copied.value = 'failed'
    }
    clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => (copied.value = null), 2000)
}

const reply = ref('')
const input = useTemplateRef<InstanceType<typeof ChatInput>>('input')

/** What an interview that was saved or discarded leaves in the box can't be sent, so it doesn't count. */
const unsent = () => status.value !== 'idle' && !!reply.value.trim()
// Leaving the page never sends an answer to the AI: Save stays and says what to do with it.
trackUnsavedEdit({
    dirty: unsent,
    open: unsent,
    save: () => Promise.resolve(false),
    discard: () => (reply.value = ''),
    problem: () => t('journal.interviewDialog.unsentAnswer', { interview: heading.value }),
})

const nearLimit = computed(() => reply.value.length > MAX_INTERVIEW_MESSAGE_LENGTH * 0.9)

async function submit() {
    if (!reply.value.trim()) return
    if (status.value !== 'waiting' && status.value !== 'paused') return
    if (held.value) return
    void pin()
    const text = reply.value
    reply.value = ''
    const sent =
        status.value === 'paused'
            ? await resumeWith(text)
            : await props.interview.send(text, props.draft)
    if (!sent && !reply.value) reply.value = text
}

const scroller = useTemplateRef<HTMLElement>('scroller')
const { onScroll, pin } = usePinnedScroll(scroller, () => [
    messages.value.length,
    messages.value.at(-1)?.text.length,
    status.value,
    updating.value,
    traceGrowth.value,
])

watch(status, async (value) => {
    if (value !== 'waiting' || !open.value) return
    await nextTick()
    input.value?.focus()
})

const dialog = useTemplateRef<HTMLDialogElement>('dialog')

const PANE_MIN_WIDTH = 320
const panes = useTemplateRef<HTMLElement>('panes')
const panesWidth = ref(0)
const paneObserver = new ResizeObserver(([entry]) => (panesWidth.value = entry.contentRect.width))
watch(panes, (el, before) => {
    if (before) paneObserver.unobserve(before)
    if (el) paneObserver.observe(el)
})
onBeforeUnmount(() => paneObserver.disconnect())
/** The draft panel's share of the width. */
const split = ref(0.5)
// A dialog too narrow for both minimums splits evenly rather than overflowing.
const paneMin = computed(() => Math.min(PANE_MIN_WIDTH, panesWidth.value / 2))
// Clamped here, not only while dragging, so a narrower window can't push the chat out.
const panelWidth = computed({
    get: () =>
        Math.round(
            Math.min(
                panesWidth.value - paneMin.value,
                Math.max(paneMin.value, split.value * panesWidth.value),
            ),
        ),
    set: (width: number) => {
        if (panesWidth.value) split.value = width / panesWidth.value
    },
})

/** The draft on show. Saving or discarding ends the interview as this closes, and it keeps its panel and width until it has faded. */
const shownCopy = shallowRef(workingCopy.value)
watch([workingCopy, open], ([copy, isOpen]) => {
    if (copy || isOpen) shownCopy.value = copy
})

function close() {
    dialog.value?.close()
}

function onClose() {
    open.value = false
    afterFade(dialog.value, () => (shownCopy.value = workingCopy.value))
}

watch(
    open,
    async (isOpen) => {
        if (isOpen) {
            dialog.value?.showModal()
            await pin()
        } else if (dialog.value?.open) {
            dialog.value.close()
        }
    },
    { flush: 'post' },
)
// A journal item builds it on its first open, which the watch never sees change.
onMounted(() => {
    if (!open.value) return
    dialog.value?.showModal()
    void pin()
})
</script>
