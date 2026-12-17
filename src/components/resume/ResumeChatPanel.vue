<template>
    <!-- Capped, so a tall chat on a short window still leaves the editor some room. -->
    <section
        class="flex max-h-[70%] min-h-0 flex-none flex-col"
        :style="{ height: `${layout.chatHeight}px` }"
        :aria-label="$t('resume.resumeChatPanel.label')"
    >
        <ResizeHandle
            v-model="layout.chatHeight"
            :label="$t('resume.resumeChatPanel.resize')"
            grows="up"
            :min="CHAT_MIN_HEIGHT"
            :max="CHAT_MAX_HEIGHT"
            :default-size="CHAT_DEFAULT_HEIGHT"
            class="border-line h-1.5 border-0 border-t-[1px] border-solid"
        />
        <!-- pb-2.5 is py-1 plus the handle's h-1.5, so the contents center between the
             handle's top border and the header's bottom one. -->
        <header
            class="border-line flex min-h-9 flex-none items-center gap-2 border-0 border-b-[1px] border-solid px-3 pt-1 pb-2.5 text-xs"
        >
            <span class="text-ink-soft min-w-0 truncate" :title="settingsText">
                {{ settingsText }}
            </span>
            <button
                type="button"
                :title="$t('resume.resumeChatPanel.settings')"
                :aria-label="$t('resume.resumeChatPanel.settings')"
                class="text-ink-soft hover:text-ink hover:bg-paper flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-md border-0 bg-transparent transition-colors disabled:cursor-default disabled:opacity-50"
                :disabled="status === 'replying'"
                @click="settings?.showModal()"
            >
                <IconGear class="h-3 w-3" aria-hidden="true" />
            </button>
            <AiTraceToggle />
            <span class="text-ink-faint min-w-0 flex-1 truncate">{{ usageText(usage) }}</span>
            <AppButton
                v-if="shortenLabel"
                variant="tonal"
                size="small"
                color="ai"
                class="flex-none"
                :disabled="busy || !!deviceStore.aiModelsError"
                @click="runShorten"
            >
                {{ shortenLabel }}
            </AppButton>
            <AppButton
                v-if="quick"
                variant="tonal"
                size="small"
                color="ai"
                class="flex-none"
                :disabled="busy || !!deviceStore.aiModelsError"
                @click="runQuick"
            >
                {{ quick.label }}
            </AppButton>
            <AppButton
                v-if="claimCheck"
                variant="tonal"
                size="small"
                color="ai"
                class="flex-none"
                :title="$t('resume.resumeChatPanel.checkClaimsTitle')"
                :disabled="busy || !!claimCheck.busy.value || !!deviceStore.aiModelsError"
                @click="claimCheck.run()"
            >
                {{ $t('resume.resumeChatPanel.checkClaims') }}
            </AppButton>
            <AppButton
                variant="tonal"
                size="small"
                class="flex-none"
                :disabled="(status === 'idle' && !messages.length) || busy"
                @click="chat.reset()"
            >
                {{ $t('resume.resumeChatPanel.newChat') }}
            </AppButton>
            <button
                type="button"
                :title="$t('resume.resumeChatPanel.hide')"
                :aria-label="$t('resume.resumeChatPanel.hide')"
                class="text-ink-soft hover:text-ink hover:bg-paper flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-md border-0 bg-transparent transition-colors"
                @click="emit('hide')"
            >
                <IconMinimize class="h-3 w-3" aria-hidden="true" />
            </button>
        </header>
        <TailorSteps v-if="tailor?.step.value" :step="tailor.step.value" />

        <div
            ref="scroller"
            role="region"
            :aria-label="$t('resume.resumeChatPanel.conversation')"
            class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-2"
            @scroll="onScroll"
        >
            <p
                v-if="!messages.length && !fullAiMessagesShown"
                class="text-ink-soft m-auto max-w-md text-center text-sm"
            >
                {{ words.intro }}{{ folderNote }} {{ runsThrough }}
            </p>

            <AiTraceView v-if="fullAiMessagesShown" :sessions="traced" />
            <ChatMessages
                :messages="bubbles"
                compact
                :replying="status === 'replying'"
                :failed="!!error"
            >
                <template #reply="{ message }">
                    <p
                        v-if="message.edit"
                        class="text-ink-soft m-0 flex items-center gap-2 px-1 text-xs"
                    >
                        <template v-if="message.edit.review && message.edit.review !== 'pending'">{{
                            $t(REVIEW_OUTCOMES[message.edit.review])
                        }}</template>
                        <template v-else-if="message.edit.review">
                            {{ editedText(message.edit) }}
                            <!-- Only the latest reply in a review answers for it: later replies refine the same edits. -->
                            <template v-if="proposal?.messageIds.at(-1) === message.id">
                                <AppButton
                                    variant="text"
                                    size="x-small"
                                    color="ai"
                                    :disabled="status === 'replying'"
                                    :title="$t('resume.resumeChatPanel.acceptAllTitle')"
                                    @click="chat.acceptAll()"
                                >
                                    {{ $t('resume.resumeChatPanel.acceptAll') }}
                                </AppButton>
                                <AppButton
                                    variant="text"
                                    size="x-small"
                                    :disabled="status === 'replying'"
                                    :title="$t('resume.resumeChatPanel.rejectAllTitle')"
                                    @click="chat.rejectAll()"
                                >
                                    {{ $t('resume.resumeChatPanel.rejectAll') }}
                                </AppButton>
                            </template>
                        </template>
                        <template v-else-if="message.edit.undone">{{
                            $t('resume.resumeChatPanel.editsUndone')
                        }}</template>
                        <template v-else>
                            {{ editedText(message.edit) }}
                            <AppButton
                                variant="text"
                                size="x-small"
                                :disabled="undoableId !== message.id || status === 'replying'"
                                :title="
                                    undoableId === message.id ? words.undoTitle : words.changedTitle
                                "
                                @click="chat.undo(message.id)"
                            >
                                {{ $t('resume.resumeChatPanel.undo') }}
                            </AppButton>
                        </template>
                    </p>
                    <span
                        v-if="message.seconds !== undefined || message.usage"
                        class="text-ink-faint px-1 text-xs"
                    >
                        {{ replyMeta(message) }}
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
                    :aria-label="$t('resume.resumeChatPanel.replying')"
                />
                {{
                    checking
                        ? words.checking
                        : editing
                          ? words.editing
                          : $t('resume.resumeChatPanel.thinking')
                }}
                <!-- Hidden, or the live region would read every tick of the clock. -->
                <span aria-hidden="true">{{ durationText(elapsed) }}</span>
            </p>

            <ClaimCheckView v-if="claimCheck?.shown.value" :check="claimCheck" />
            <p v-if="error" class="text-danger m-0 text-sm" role="alert">{{ error }}</p>
            <!-- The old CLI may not see the new login, so the next message carries on in a new session. -->
            <AiChatSignIn v-if="signInNeeded" @signed-in="chat.stop()" />
            <p v-if="crowded !== null" class="text-warning m-0 text-sm" role="status">
                {{
                    $t(
                        'resume.resumeChatPanel.crowded',
                        {
                            count: formatNumber(crowded),
                            max: formatNumber(RECOMMENDED_LIVE_CHATS),
                        },
                        crowded,
                    )
                }}
            </p>
            <AiModelsError />
        </div>

        <form
            class="border-line flex flex-none items-end gap-2 border-x-0 border-t-[1px] border-b-0 border-solid px-3 py-2"
            @submit.prevent="submit"
        >
            <label :for="inputId" class="sr-only">{{
                $t('resume.resumeChatPanel.messageLabel')
            }}</label>
            <!-- A column, so the box stretches: as a row item, field-sizing shrinks it to its text. -->
            <div class="flex min-w-0 flex-1 flex-col">
                <ChatInput
                    :id="inputId"
                    v-model="draft"
                    compact
                    :placeholder="words.placeholder"
                    :maxlength="MAX_RESUME_CHAT_MESSAGE_LENGTH"
                    @send="submit"
                />
            </div>
            <AppButton v-if="busy" variant="tonal" @click="stop">
                {{ $t('resume.resumeChatPanel.stop') }}
            </AppButton>
            <AppButton
                v-else
                variant="tonal"
                color="ai"
                type="submit"
                :disabled="!draft.trim() || !!deviceStore.aiModelsError"
            >
                {{ $t('resume.resumeChatPanel.send') }}
            </AppButton>
        </form>
        <!-- Native <dialog>: showModal() brings the focus trap and Escape to close. -->
        <dialog
            ref="settings"
            class="bg-raised text-ink m-auto w-[min(22rem,90vw)] border-0 p-0 backdrop:bg-black/40"
            style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
            :aria-labelledby="`${inputId}-settings-title`"
        >
            <form method="dialog" class="flex flex-col gap-4 p-5">
                <h2 :id="`${inputId}-settings-title`" class="text-lg font-semibold">
                    {{ $t('resume.resumeChatPanel.settings') }}
                </h2>
                <AiModelsError v-if="deviceStore.aiModelsError" />
                <SelectField
                    v-else
                    :id="`${inputId}-model`"
                    v-model="model"
                    :label="$t('resume.resumeChatPanel.model')"
                    :options="modelOptions"
                />
                <LimitedModelNote
                    v-if="!deviceStore.aiModelsError"
                    class="-mt-3"
                    :model="taskModel"
                />
                <SelectField
                    v-if="modelSupportsEffort && !deviceStore.aiModelsError"
                    :id="`${inputId}-effort`"
                    v-model="effort"
                    :label="$t('resume.resumeChatPanel.effort')"
                    :options="effortOptions"
                />
                <ToggleSwitch
                    v-if="reviewable"
                    v-model="reviewEdits"
                    :label="$t('resume.resumeChatPanel.reviewEdits')"
                    label-side="end"
                >
                    <span class="flex flex-col">
                        {{ $t('resume.resumeChatPanel.reviewEdits') }}
                        <span class="text-ink-soft text-xs">{{
                            $t('resume.resumeChatPanel.reviewEditsHint')
                        }}</span>
                    </span>
                </ToggleSwitch>
                <div class="flex justify-end">
                    <AppButton variant="tonal" size="small" type="submit" color="primary">{{
                        $t('common.done')
                    }}</AppButton>
                </div>
            </form>
        </dialog>
    </section>
</template>

<script setup lang="ts">
// The AI chat under a markdown tab's editor (sc-292). The conversation is the
// chat's own state (composables/resumeChat.ts), so hiding the panel loses nothing.
import { computed, onMounted, ref, useId, useTemplateRef } from 'vue'
import IconGear from '../../assets/icons/gear.svg?component'
import IconMinimize from '../../assets/icons/window-minimize.svg?component'
import { fullAiMessagesShown, useChatTrace } from '../../composables/aiTrace'
import { usePinnedScroll } from '../../composables/chatScroll'
import { durationText, usageText } from '../../composables/aiUsage'
import type {
    ChatQuickAction,
    ChatWording,
    ResumeChat,
    ResumeChatBubble,
    ResumeChatEdit,
    ReviewOutcome,
} from '../../composables/resumeChat'
import {
    CHAT_DEFAULT_HEIGHT,
    CHAT_MAX_HEIGHT,
    CHAT_MIN_HEIGHT,
    useResumeLayout,
} from '../../composables/resumeLayout'
import { formatNumber, t, type MessageKey } from '../../i18n'
import { AI_EFFORTS, isAiEffort, type AiEffort } from '../../shared/ai'
import { MAX_RESUME_CHAT_MESSAGE_LENGTH, RECOMMENDED_LIVE_CHATS } from '../../shared/resumeChat'
import type { DeviceSettingsPatch } from '../../models'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import AiTraceToggle from '../dev/AiTraceToggle.vue'
import AiTraceView from '../dev/AiTraceView.vue'
import ChatInput from '../ui/ChatInput.vue'
import ChatMessages from '../ui/ChatMessages.vue'
import ResizeHandle from '../ui/ResizeHandle.vue'
import AiModelsError from '../ui/AiModelsError.vue'
import AiChatSignIn from '../ui/AiChatSignIn.vue'
import LimitedModelNote from '../ui/LimitedModelNote.vue'
import SelectField from '../ui/SelectField.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import AppButton from '../ui/AppButton.vue'
import ProgressRing from '../ui/ProgressRing.vue'
import ClaimCheckView from './ClaimCheckView.vue'
import TailorSteps from './TailorSteps.vue'
import type { ClaimCheck } from '../../composables/claimCheck'
import { shortenMessage, type ResumeTailor } from '../../composables/resumeTailor'

// A function, since text translated at import would miss the locale set at startup.
const resumeWording = (): ChatWording => ({
    intro: t('resume.resumeChatPanel.wording.intro'),
    // ChatWording's folder note is appended to the intro as is, so it carries its own space.
    folder: ` ${t('resume.resumeChatPanel.wording.folder')}`,
    placeholder: t('resume.resumeChatPanel.wording.placeholder'),
    undoTitle: t('composables.resumeChat.wording.undoTitle'),
    changedTitle: t('composables.resumeChat.wording.changedTitle'),
    editing: t('resume.resumeChatPanel.wording.editing'),
    checking: t('resume.resumeChatPanel.wording.checking'),
})

const props = defineProps<{
    chat: ResumeChat
    /** The document is tied to an application, so there is a listing to tailor to. */
    linked?: boolean
    wording?: ChatWording
    /** Replaces "Tailor Resume". */
    quickAction?: ChatQuickAction
    /** The document's page limit while its PDF is over it, for "Shorten to N pages" (sc-294). */
    shortenTo?: number | null
    /** Adds "Check claims" (sc-295). */
    claimCheck?: ClaimCheck
    /** Adds the review setting (sc-291): the question chat always writes its answer straight in. */
    reviewable?: boolean
    /** What "Tailor Resume" runs on a linked document (sc-293). */
    tailor?: ResumeTailor
}>()
const emit = defineEmits<{ hide: [] }>()

// A chat never changes identity under a panel, so its refs can be taken once.
const {
    status,
    messages,
    error,
    signInNeeded,
    editing,
    checking,
    usage,
    elapsed,
    undoableId,
    sessionIds,
    crowded,
    proposal,
} = props.chat

const REVIEW_OUTCOMES: Record<ReviewOutcome, MessageKey> = {
    accepted: 'resume.resumeChatPanel.review.accepted',
    rejected: 'resume.resumeChatPanel.review.rejected',
    partly: 'resume.resumeChatPanel.review.partly',
}

const { traced, bubbles, growth: traceGrowth } = useChatTrace(sessionIds, messages)

const deviceStore = useDeviceSettingsStore()
if (!deviceStore.aiProviders.length) void deviceStore.loadAiProviders()

const runsThrough = computed(() => {
    const provider = deviceStore.aiProvider?.label
    return provider
        ? t('resume.resumeChatPanel.runsThrough', { provider })
        : t('resume.resumeChatPanel.runsThroughUnknown')
})

// The settings dialog's pickers are this machine's resume chat settings: main reads them when a
// session starts, so a pick is saved before the next message goes.
let saving: Promise<unknown> = Promise.resolve()

function save(patch: DeviceSettingsPatch) {
    saving = deviceStore.updateDeviceSettings(patch).catch(() => undefined)
}

const modelOptions = computed(() =>
    (deviceStore.aiProvider?.models ?? []).map((m) => ({ value: m.id, label: m.label })),
)
const EFFORT_LABELS: Record<AiEffort, MessageKey> = {
    low: 'resume.resumeChatPanel.efforts.low',
    medium: 'resume.resumeChatPanel.efforts.medium',
    high: 'resume.resumeChatPanel.efforts.high',
    max: 'resume.resumeChatPanel.efforts.max',
}
const effortOptions = computed(() =>
    AI_EFFORTS.map((e) => ({ value: e, label: t(EFFORT_LABELS[e]) })),
)

// The question chat shares these settings, so the resume chat's task stands for both.
const taskModel = computed(() => deviceStore.taskModel('resume-chat'))
const model = computed({
    get: () => taskModel.value?.id ?? '',
    set: (value: string) => {
        if (modelOptions.value.some((m) => m.value === value)) save({ resumeAiModel: value })
    },
})
const effort = computed({
    get: () => deviceStore.taskEffort('resume-chat'),
    set: (value: string) => {
        if (isAiEffort(value)) save({ resumeAiEffort: value })
    },
})
// Read when a message is sent, so a change applies from the next reply; a review already open stays.
const reviewEdits = computed({
    get: () => deviceStore.settings?.resumeAiReview ?? true,
    set: (value: boolean) => save({ resumeAiReview: value }),
})
const modelSupportsEffort = computed(
    () => !!deviceStore.aiProvider?.capabilities.effort && !!taskModel.value?.supportsEffort,
)

// Shown as text, since the settings change rarely enough to live behind the gear.
const settingsText = computed(() =>
    [
        taskModel.value?.label ?? t('resume.resumeChatPanel.noModel'),
        modelSupportsEffort.value &&
            effortOptions.value.find((e) => e.value === effort.value)?.label,
    ]
        .filter(Boolean)
        .join(' · '),
)

const settings = useTemplateRef<HTMLDialogElement>('settings')

const words = computed(() => props.wording ?? resumeWording())
const folderNote = computed(() =>
    deviceStore.aiProvider?.capabilities.folderTools ? (words.value.folder ?? '') : '',
)

function editedText(edit: ResumeChatEdit) {
    if (words.value.edited) return words.value.edited
    if (!edit.style) return t('resume.resumeChatPanel.edited.document')
    return edit.before === edit.after
        ? t('resume.resumeChatPanel.edited.style')
        : t('resume.resumeChatPanel.edited.both')
}

const replyMeta = (message: ResumeChatBubble) =>
    [message.seconds !== undefined && durationText(message.seconds), usageText(message.usage)]
        .filter(Boolean)
        .join(' · ')

const inputId = `resume-chat-${useId()}`
const draft = ref('')

/** The chat is replying, or "Tailor Resume" is between its turns. */
const busy = computed(() => status.value === 'replying' || !!props.tailor?.running.value)

// Stop ends a tailoring run too, at whatever step it is on.
function stop() {
    if (props.tailor?.running.value) props.tailor.stop()
    else void props.chat.stop()
}

async function submit() {
    if (!draft.value.trim() || busy.value || deviceStore.aiModelsError) return
    void pin()
    const text = draft.value
    draft.value = ''
    await saving
    const sent = await props.chat.send(text)
    if (!sent && !draft.value) draft.value = text
}

const quick = computed(
    () =>
        props.quickAction ??
        (props.linked && props.tailor ? { label: t('resume.resumeChatPanel.tailor') } : null),
)

// A question's quick action starts a fresh session, so an earlier conversation doesn't steer it.
async function runQuick() {
    if (!quick.value || busy.value) return
    void pin()
    const action = props.quickAction
    if (!action) {
        await saving
        await props.tailor?.start()
        return
    }
    await props.chat.reset()
    await saving
    await props.chat.send(action.message)
}

const shortenLabel = computed(() => {
    const limit = props.shortenTo
    return limit ? t('resume.resumeChatPanel.shorten', { count: formatNumber(limit) }, limit) : null
})

// In the same conversation, unlike Tailor: what was just asked for is worth keeping.
async function runShorten() {
    const limit = props.shortenTo
    if (!limit || busy.value) return
    void pin()
    await saving
    await props.chat.send(shortenMessage(limit), { shorten: true })
}

// Follows new text only while the user is at the bottom, as the interview does.
const scroller = useTemplateRef<HTMLElement>('scroller')
const { onScroll, pin, scrollDown } = usePinnedScroll(scroller, () => [
    messages.value.length,
    messages.value.at(-1)?.text.length,
    status.value,
    editing.value,
    checking.value,
    traceGrowth.value,
])

onMounted(scrollDown)

// The height is per machine, like the Documents panel's width.
const layout = useResumeLayout()
</script>
