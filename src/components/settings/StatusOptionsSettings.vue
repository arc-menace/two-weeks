<template>
    <section ref="root" data-focus-list class="flex flex-col gap-3">
        <p class="text-ink-soft text-sm">
            {{ $t('settings.statusOptionsSettings.intro') }}
        </p>

        <!-- One box, so the form's margin is the only gap it brings and shrinks away with it. -->
        <div>
            <ul class="flex list-none flex-col gap-1 p-0">
                <li
                    v-for="option in settingsStore.applicationStatusOptions"
                    :key="option.id"
                    :data-focus-row="option.id"
                    class="border-line rounded-lg border-[1px] border-solid px-3 py-2"
                >
                    <SwapTransition>
                        <div
                            v-if="editingId === option.id && editDraft"
                            class="flex flex-wrap items-center gap-3"
                        >
                            <ChangedOutsideBar
                                v-if="changedOutside"
                                class="basis-full"
                                @reload="reload"
                            />
                            <StatusOptionIcon :option="option" />
                            <TextField
                                :id="`status-option-${option.id}`"
                                v-model="editDraft.status"
                                :aria-label="$t('settings.statusOptionsSettings.status')"
                                input-class="w-full"
                                class="min-w-[8rem] flex-1"
                            />
                            <SelectField
                                :id="`status-option-kind-${option.id}`"
                                v-model="editDraft.kind"
                                :aria-label="$t('settings.statusOptionsSettings.countsAs')"
                                :options="KIND_SELECT_OPTIONS"
                                class="w-32"
                            />
                            <IconPicker v-model="editDraft.icon" />
                            <ColorSwatches v-model="editDraft.color" />
                            <!-- Grouped so that on a narrow window the pair wraps
                             together rather than stranding Cancel on its own line. -->
                            <div class="ms-auto flex items-center gap-2">
                                <AppButton
                                    variant="flat"
                                    color="primary"
                                    size="small"
                                    :loading="busy"
                                    :disabled="!editDraft.status.trim()"
                                    @click="saveEdit(option)"
                                >
                                    {{ $t('common.save') }}
                                </AppButton>
                                <AppButton
                                    variant="text"
                                    size="small"
                                    :disabled="busy"
                                    @click="cancel"
                                >
                                    {{ $t('common.cancel') }}
                                </AppButton>
                            </div>
                        </div>

                        <div v-else class="flex flex-wrap items-center gap-3">
                            <StatusOptionIcon :option="option" />
                            <span class="min-w-0 flex-1 truncate text-sm">{{ option.status }}</span>
                            <span v-if="option.kind" class="text-ink-faint text-xs">
                                {{ STATUS_KIND_LABELS[option.kind] }}
                            </span>
                            <AppButton
                                variant="tonal"
                                size="small"
                                :disabled="busy"
                                @click="startEditing(option)"
                            >
                                {{ $t('common.edit') }}
                            </AppButton>
                            <AppButton
                                variant="tonal"
                                size="small"
                                color="error"
                                :disabled="busy"
                                @click="remove(option.id)"
                            >
                                {{ $t('common.remove') }}
                            </AppButton>
                        </div>
                    </SwapTransition>
                </li>
            </ul>

            <p
                v-if="settingsStore.applicationStatusOptions.length === 0"
                class="text-ink-soft mt-3 text-sm italic"
            >
                {{ $t('settings.statusOptionsSettings.empty') }}
            </p>

            <!-- Adding reuses the same row shape as editing, so the form and the
             list read as one thing rather than a list plus a dialog. -->
            <Transition name="tw-reveal">
                <div v-if="addDraft" class="mt-3">
                    <div
                        class="border-line flex flex-wrap items-center gap-3 rounded-lg border-[1px] border-dashed px-3 py-2"
                    >
                        <TextField
                            id="new-status-option"
                            v-model="addDraft.status"
                            :aria-label="$t('settings.statusOptionsSettings.status')"
                            input-class="w-full"
                            class="min-w-[8rem] flex-1"
                            :placeholder="$t('settings.statusOptionsSettings.statusPlaceholder')"
                        />
                        <SelectField
                            id="new-status-option-kind"
                            v-model="addDraft.kind"
                            :aria-label="$t('settings.statusOptionsSettings.countsAs')"
                            :options="KIND_SELECT_OPTIONS"
                            class="w-32"
                        />
                        <IconPicker v-model="addDraft.icon" />
                        <ColorSwatches v-model="addDraft.color" />
                        <div class="ms-auto flex items-center gap-2">
                            <AppButton
                                variant="flat"
                                color="primary"
                                size="small"
                                :loading="busy"
                                :disabled="!addDraft.status.trim()"
                                @click="add"
                            >
                                {{ $t('common.add') }}
                            </AppButton>
                            <AppButton variant="text" size="small" :disabled="busy" @click="cancel">
                                {{ $t('common.cancel') }}
                            </AppButton>
                        </div>
                    </div>
                </div>
            </Transition>
        </div>

        <div class="flex items-center gap-2">
            <AppButton
                v-if="!adding"
                data-focus-fallback
                variant="tonal"
                size="small"
                @click="startAdding"
            >
                <IconPlus class="me-1.5 h-3 w-3" aria-hidden="true" />
                {{ $t('settings.statusOptionsSettings.addStatus') }}
            </AppButton>
            <span v-if="error" role="alert" class="text-danger text-sm">{{ error }}</span>
            <div class="ms-auto flex items-center gap-2">
                <template v-if="confirmingReset">
                    <span class="text-ink-soft text-sm">
                        {{ $t('settings.statusOptionsSettings.resetPrompt') }}
                    </span>
                    <AppButton
                        variant="tonal"
                        size="small"
                        color="error"
                        :loading="busy"
                        @click="resetToDefaults"
                    >
                        {{ $t('settings.statusOptionsSettings.reset') }}
                    </AppButton>
                    <AppButton
                        variant="text"
                        size="small"
                        :disabled="busy"
                        @click="confirmingReset = false"
                    >
                        {{ $t('common.cancel') }}
                    </AppButton>
                </template>
                <AppButton
                    v-else
                    variant="tonal"
                    size="small"
                    :disabled="busy"
                    @click="confirmingReset = true"
                >
                    {{ $t('settings.statusOptionsSettings.resetToDefaults') }}
                </AppButton>
            </div>
        </div>
    </section>
</template>

<script setup lang="ts">
// The user's configured list of application statuses.
//
// A row wraps rather than scrolls: editing one swaps its text for a name field,
// an icon picker, the palette and two buttons, which is wider than the page's
// column. Wrapping turns that into two lines; a nowrap row turned it into a
// horizontal scrollbar under the whole list. Lives in Settings rather
// than behind the "Add event" popup because the list is app configuration —
// the popup takes free text regardless, so nothing here is on the critical path
// to logging an event.
import { computed, ref, useTemplateRef, watch } from 'vue'

import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import ColorSwatches from '../ui/ColorSwatches.vue'
import IconPicker from '../ui/IconPicker.vue'
import SelectField from '../ui/SelectField.vue'
import StatusOptionIcon from './StatusOptionIcon.vue'
import SwapTransition from '../ui/SwapTransition.vue'
import TextField from '../ui/TextField.vue'
import IconPlus from '../../assets/icons/plus.svg?component'
import { removeRowById } from '../../composables/deleteFocus'
import { useListEditor } from '../../composables/listEditor'
import { KIND_SELECT_OPTIONS, followNameKind, kindFromSelect } from '../../drafts/statusDraft'
import { DEFAULT_STATUS_COLOR, STATUS_KIND_LABELS } from '../../shared/applicationStatus'
import { useSettingsStore } from '../../store/settings'
import type { ApplicationStatusOption } from '../../models'
import { t } from '../../i18n'
import AppButton from '../ui/AppButton.vue'

const settingsStore = useSettingsStore()

/** `kind` is the select's string; '' is none. */
type OptionDraft = { status: string; icon: string | null; color: string | null; kind: string }

const {
    adding,
    editingId,
    addDraft,
    editDraft,
    busy,
    error,
    changedOutside,
    reload,
    run,
    startAdding: openAdd,
    startEditing: openEdit,
    cancel,
    submitAdd,
    submitEdit,
    askBeforeLeaving,
} = useListEditor<OptionDraft>({
    editDraftOf: (id) => {
        const option = settingsStore.applicationStatusOptions.find((o) => o.id === id)
        return option ? optionDraftOf(option) : null
    },
})
const confirmingReset = ref(false)

// Typing a name picks its guessed kind until the user picks one themselves.
const openDraft = computed(() => addDraft.value ?? editDraft.value)
watch(
    () => [openDraft.value, openDraft.value?.status] as const,
    ([d, name], [previousDraft, previous]) => {
        if (d && d === previousDraft && name !== undefined && previous !== undefined) {
            d.kind = followNameKind(d.kind, previous, name)
        }
    },
)

function optionDraftOf(option: ApplicationStatusOption): OptionDraft {
    return {
        status: option.status,
        icon: option.icon,
        color: option.color,
        kind: option.kind ?? '',
    }
}

function startEditing(option: ApplicationStatusOption) {
    openEdit(option.id, optionDraftOf(option))
}

function startAdding() {
    openAdd({ status: '', icon: null, color: DEFAULT_STATUS_COLOR, kind: '' })
}

async function saveEdit(option: ApplicationStatusOption) {
    if (!editDraft.value?.status.trim()) return
    await submitEdit((edited) =>
        settingsStore.updateApplicationStatusOption({
            ...option,
            ...edited,
            status: edited.status.trim(),
            kind: kindFromSelect(edited.kind),
        }),
    )
}

async function add() {
    if (!addDraft.value?.status.trim()) return
    await submitAdd((draft) =>
        settingsStore.createApplicationStatusOption({
            ...draft,
            status: draft.status.trim(),
            kind: kindFromSelect(draft.kind),
        }),
    )
}

askBeforeLeaving(
    async () => {
        if (adding.value) return add()
        const option = settingsStore.applicationStatusOptions.find((o) => o.id === editingId.value)
        if (option) await saveEdit(option)
    },
    () =>
        openDraft.value?.status.trim() === ''
            ? t('settings.statusOptionsSettings.nameRequired')
            : null,
)

const root = useTemplateRef<HTMLElement>('root')

async function remove(id: string) {
    await removeRowById(root.value, id, () =>
        run(() => settingsStore.deleteApplicationStatusOption(id)),
    )
}

async function resetToDefaults() {
    cancel()
    if (await run(() => settingsStore.resetApplicationStatusOptions())) {
        confirmingReset.value = false
    }
}
</script>
