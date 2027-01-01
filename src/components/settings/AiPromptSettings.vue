<template>
    <section class="flex flex-col gap-3">
        <div class="min-w-0">
            <h3 class="text-base font-semibold">{{ $t('settings.aiPromptSettings.title') }}</h3>
            <p class="text-ink-soft mt-0.5 text-sm">
                {{ $t('settings.aiPromptSettings.intro') }}
            </p>
        </div>
        <p v-if="loadError" role="alert" class="text-danger m-0 text-sm">{{ loadError }}</p>
        <ul class="m-0 flex list-none flex-col gap-2 p-0">
            <li v-for="task in AI_PROMPT_TASKS" :key="task.id">
                <details
                    class="tw-details border-line rounded-lg border-[1px] border-solid px-3 py-2"
                >
                    <summary class="flex cursor-pointer items-center justify-between gap-3">
                        <span class="text-sm font-medium">{{ task.label }}</span>
                        <span class="flex flex-none items-center gap-3">
                            <span class="text-ink-faint text-xs">{{ summaryOf(task.id) }}</span>
                            <IconChevronDown
                                class="tw-details-caret text-ink-faint h-3 w-3 flex-none"
                                aria-hidden="true"
                            />
                        </span>
                    </summary>
                    <div class="flex flex-col gap-4 pt-3">
                        <p class="text-ink-soft m-0 text-sm">{{ task.description }}</p>
                        <AutoGrowTextarea
                            :id="`settings-prompt-notes-${task.id}`"
                            v-model="drafts[task.id].notes"
                            :label="$t('settings.aiPromptSettings.notes')"
                            :hint="$t('settings.aiPromptSettings.notesHint')"
                            :min-rows="3"
                            :max-rows="12"
                            @update:model-value="schedule(task.id)"
                        />
                        <p v-if="notesError(task.id)" class="text-danger -mt-3 mb-0 text-xs">
                            {{ notesError(task.id) }}
                        </p>

                        <details class="tw-details" :open="settingOf(task.id).custom">
                            <summary
                                class="text-ink-soft flex cursor-pointer items-center justify-between gap-3 text-sm"
                            >
                                {{ $t('settings.aiPromptSettings.advanced') }}
                                <IconChevronDown
                                    class="tw-details-caret text-ink-faint h-3 w-3 flex-none"
                                    aria-hidden="true"
                                />
                            </summary>
                            <!-- No gap: each part below brings its own margin, which slides shut with it. -->
                            <div class="flex flex-col pt-3">
                                <div class="tw-setting-row flex items-start justify-between gap-4">
                                    <div class="min-w-0">
                                        <h4 class="text-sm font-semibold">
                                            {{ $t('settings.aiPromptSettings.ownPrompt') }}
                                        </h4>
                                        <p class="text-ink-soft mt-0.5 text-sm">
                                            {{ $t('settings.aiPromptSettings.ownPromptHint') }}
                                        </p>
                                    </div>
                                    <ToggleSwitch
                                        :model-value="settingOf(task.id).custom"
                                        :label="
                                            $t('settings.aiPromptSettings.ownPromptFor', {
                                                task: task.label,
                                            })
                                        "
                                        :disabled="!appPrompts"
                                        class="mt-1"
                                        @update:model-value="(on) => setCustom(task.id, on)"
                                    />
                                </div>

                                <Transition name="tw-reveal">
                                    <div v-if="changedOf(task.id).length" class="mt-3">
                                        <div
                                            class="bg-warning/10 flex flex-col gap-2 rounded-lg p-3"
                                            role="status"
                                        >
                                            <p class="m-0 text-sm font-semibold">
                                                {{ $t('settings.aiPromptSettings.changedTitle') }}
                                            </p>
                                            <p class="text-ink-soft m-0 text-sm">
                                                {{ $t('settings.aiPromptSettings.changedIntro') }}
                                            </p>
                                            <div v-for="file in changedOf(task.id)" :key="file">
                                                <p
                                                    v-if="task.parts.length > 1"
                                                    class="text-ink-soft m-0 mb-1 text-xs font-medium"
                                                >
                                                    {{ partLabel(task, file) }}
                                                </p>
                                                <TextDiff
                                                    :before="settingOf(task.id).parts[file]!.base"
                                                    :after="appPrompts![task.id][file]!"
                                                />
                                            </div>
                                            <div class="flex gap-2">
                                                <AppButton
                                                    variant="tonal"
                                                    size="small"
                                                    @click="resetToApp(task.id)"
                                                >
                                                    {{ $t('settings.aiPromptSettings.resetToApp') }}
                                                </AppButton>
                                                <AppButton
                                                    variant="tonal"
                                                    size="small"
                                                    @click="keepMine(task.id)"
                                                >
                                                    {{ $t('settings.aiPromptSettings.keepMine') }}
                                                </AppButton>
                                            </div>
                                        </div>
                                    </div>
                                </Transition>

                                <Transition name="tw-reveal">
                                    <div v-if="settingOf(task.id).custom" class="mt-3">
                                        <div class="flex flex-col gap-3">
                                            <AutoGrowTextarea
                                                v-for="part in task.parts"
                                                :id="`settings-prompt-${task.id}-${part.file}`"
                                                :key="part.file"
                                                v-model="drafts[task.id].parts[part.file]!"
                                                :label="part.label"
                                                :min-rows="6"
                                                :max-rows="20"
                                                @update:model-value="schedule(task.id)"
                                            />
                                            <p
                                                v-if="promptError(task.id)"
                                                class="text-danger -mt-2 mb-0 text-xs"
                                            >
                                                {{ promptError(task.id) }}
                                            </p>
                                            <div>
                                                <AppButton
                                                    variant="tonal"
                                                    size="small"
                                                    :disabled="!appPrompts || matchesApp(task.id)"
                                                    @click="resetToApp(task.id)"
                                                >
                                                    {{ $t('settings.aiPromptSettings.resetToApp') }}
                                                </AppButton>
                                            </div>
                                        </div>
                                    </div>
                                </Transition>
                            </div>
                        </details>
                    </div>
                </details>
            </li>
        </ul>
    </section>
</template>

<script setup lang="ts">
// Per-task notes and own prompts (sc-114). Text saves after a pause in typing, like
// the home address; the switch and buttons save at once. The app's texts come
// from main so a copy can start from them and a changed one can be shown.
import { onMounted, reactive, ref, watch } from 'vue'

import IconChevronDown from '../../assets/icons/chevron-down.svg?component'
import AutoGrowTextarea from '../ui/AutoGrowTextarea.vue'
import TextDiff from '../ui/TextDiff.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import {
    AI_PROMPT_TASKS,
    EMPTY_PROMPT_SETTING,
    MAX_CUSTOM_PROMPT,
    MAX_PROMPT_NOTES,
    aiPromptsPatch,
    changedAppParts,
    type AiPromptSetting,
    type AiPromptTask,
    type AiPromptTaskId,
    type AppPrompts,
    type CustomPromptPart,
} from '../../shared/aiPrompts'
import { useDebouncedSave } from '../../composables/debouncedSave'
import { ipcErrorMessage } from '../../composables/ipcError'
import { formatNumber, t } from '../../i18n'
import { showIfFailed } from '../../composables/failureNotice'
import { useUserStore } from '../../store/user'
import AppButton from '../ui/AppButton.vue'

const SAVE_DELAY_MS = 500

const userStore = useUserStore()
const appPrompts = ref<AppPrompts | null>(null)
const loadError = ref('')

const settingOf = (id: AiPromptTaskId): AiPromptSetting =>
    userStore.user?.aiPrompts[id] ?? EMPTY_PROMPT_SETTING

type Draft = { notes: string; parts: Record<string, string> }

function draftOf(task: AiPromptTask): Draft {
    const setting = settingOf(task.id)
    return {
        notes: setting.notes,
        parts: Object.fromEntries(
            task.parts.map((p) => [p.file, setting.parts[p.file]?.text ?? '']),
        ),
    }
}

// Own copies, so a pending save never fights what the user is typing.
const drafts = reactive(
    Object.fromEntries(AI_PROMPT_TASKS.map((t) => [t.id, draftOf(t)])) as Record<
        AiPromptTaskId,
        Draft
    >,
)

onMounted(async () => {
    try {
        appPrompts.value = await window.api.getAppPrompts()
    } catch (err) {
        loadError.value = t('settings.aiPromptSettings.loadFailed', { error: ipcErrorMessage(err) })
    }
})

const partLabel = (task: AiPromptTask, file: string) =>
    task.parts.find((p) => p.file === file)?.label ?? file

const changedOf = (id: AiPromptTaskId) =>
    appPrompts.value ? changedAppParts(settingOf(id), appPrompts.value[id]) : []

function summaryOf(id: AiPromptTaskId) {
    const setting = settingOf(id)
    if (setting.custom)
        return setting.notes.trim()
            ? t('settings.aiPromptSettings.summary.ownPromptNotes')
            : t('settings.aiPromptSettings.summary.ownPrompt')
    return setting.notes.trim() ? t('settings.aiPromptSettings.notes') : ''
}

/** Writes per task still in flight, so a reply never overwrites newer typing. */
const inFlight = new Map<AiPromptTaskId, number>()

/** Writes what `change` changes in the task's setting as the store holds it, which includes writes still in flight. */
function write(id: AiPromptTaskId, change: (setting: AiPromptSetting) => AiPromptSetting) {
    const setting = settingOf(id)
    const patch = aiPromptsPatch(id, setting, change(setting))
    if (!patch) return
    inFlight.set(id, (inFlight.get(id) ?? 0) + 1)
    showIfFailed(
        userStore
            .updateUser({ aiPrompts: patch })
            .finally(() => inFlight.set(id, inFlight.get(id)! - 1)),
    )
}

/** `setting` with the drafts' text laid over the parts it has. */
function withDrafts(id: AiPromptTaskId, setting: AiPromptSetting): AiPromptSetting {
    const parts: Record<string, CustomPromptPart> = { ...setting.parts }
    for (const [file, text] of Object.entries(drafts[id].parts)) {
        const part = parts[file]
        if (part) parts[file] = { ...part, text }
    }
    return { ...setting, notes: drafts[id].notes, parts }
}

/** Why the notes can't be saved, or ''. */
const notesError = (id: AiPromptTaskId) =>
    drafts[id].notes.length > MAX_PROMPT_NOTES
        ? t('settings.aiPromptSettings.notesTooLong', { max: formatNumber(MAX_PROMPT_NOTES) })
        : ''

/** Why the own prompt can't be saved, or ''. */
const promptError = (id: AiPromptTaskId) =>
    Object.values(drafts[id].parts).some((t) => t.length > MAX_CUSTOM_PROMPT)
        ? t('settings.aiPromptSettings.promptTooLong', { max: formatNumber(MAX_CUSTOM_PROMPT) })
        : ''

const canSave = (id: AiPromptTaskId) => !notesError(id) && !promptError(id)

const { schedule, cancel, isPending } = useDebouncedSave((id: AiPromptTaskId) => {
    if (canSave(id)) write(id, (s) => withDrafts(id, s))
}, SAVE_DELAY_MS)

// Text saved from elsewhere shows here, unless this task has typing still to save.
watch(
    () => userStore.user?.aiPrompts,
    () => {
        for (const task of AI_PROMPT_TASKS) {
            if (!isPending(task.id) && !inFlight.get(task.id)) drafts[task.id] = draftOf(task)
        }
    },
)

/** The switch's and buttons' writes carry the drafts' text, so a waiting text save is dropped. */
function writeNow(id: AiPromptTaskId, change: (setting: AiPromptSetting) => AiPromptSetting) {
    cancel(id)
    if (canSave(id)) write(id, change)
}

const fromApp = (text: string): CustomPromptPart => ({ text, base: text })

function setCustom(id: AiPromptTaskId, on: boolean) {
    const app = appPrompts.value?.[id]
    if (!app) return
    // A copy kept from an earlier time it was on comes back; missing parts start from the app's.
    for (const [file, text] of Object.entries(app)) {
        if (!settingOf(id).parts[file]) drafts[id].parts[file] = text
    }
    writeNow(id, (setting) => {
        const current = withDrafts(id, setting)
        const parts = Object.fromEntries(
            Object.entries(app).map(([file, text]) => [
                file,
                current.parts[file] ?? { text: drafts[id].parts[file] ?? text, base: text },
            ]),
        )
        return { ...current, custom: on, parts }
    })
}

function resetToApp(id: AiPromptTaskId) {
    const app = appPrompts.value?.[id]
    if (!app) return
    for (const [file, text] of Object.entries(app)) drafts[id].parts[file] = text
    writeNow(id, (setting) => ({
        ...withDrafts(id, setting),
        custom: true,
        parts: Object.fromEntries(Object.entries(app).map(([file, text]) => [file, fromApp(text)])),
    }))
}

/** Accepts the app's change without taking it, so the notice goes away. */
function keepMine(id: AiPromptTaskId) {
    const app = appPrompts.value?.[id]
    if (!app) return
    writeNow(id, (setting) => {
        const current = withDrafts(id, setting)
        const parts = Object.fromEntries(
            Object.entries(current.parts).map(([file, part]) => [
                file,
                { text: part.text, base: app[file] ?? part.base },
            ]),
        )
        return { ...current, custom: true, parts }
    })
}

const matchesApp = (id: AiPromptTaskId) => {
    const app = appPrompts.value?.[id]
    return !!app && Object.entries(app).every(([file, text]) => drafts[id].parts[file] === text)
}
</script>
