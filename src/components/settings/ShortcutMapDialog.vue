<template>
    <!-- Native <dialog> for the same reasons as NewCompanyModal: focus trap,
         inert backdrop and Escape come with showModal(). -->
    <dialog
        ref="dialog"
        :aria-labelledby="titleId"
        class="bg-raised text-ink m-auto w-[min(26rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        @keydown="capture"
        @keyup="release"
        @close="settle(null)"
    >
        <div class="flex flex-col gap-4 p-5">
            <h2 :id="titleId" class="text-lg font-semibold">
                {{ $t('settings.shortcutMapDialog.title', { action: action?.label ?? '' }) }}
            </h2>

            <!-- Holds focus while listening: a removed Retry button would drop it
                 outside the dialog, where keys never reach the capture handler. -->
            <div
                ref="box"
                tabindex="-1"
                class="border-line flex h-14 items-center justify-center rounded-lg border-[1px] border-dashed text-lg font-semibold outline-none"
                aria-live="polite"
            >
                <span v-if="binding">{{ formatBinding(binding) }}</span>
                <span v-else-if="held">{{ held }}</span>
                <span v-else class="text-ink-soft text-sm font-normal">
                    {{ $t('settings.shortcutMapDialog.listening') }}
                </span>
            </div>

            <p v-if="problem" class="text-danger m-0 text-sm">{{ problem }}</p>
            <p v-else-if="conflicts.length" class="text-ink-soft m-0 text-sm">
                {{ $t('settings.shortcutMapDialog.conflicts', { actions: conflictNames }) }}
            </p>

            <div class="flex justify-end gap-2">
                <AppButton v-if="binding" variant="tonal" size="small" @click="retry">
                    {{ $t('common.retry') }}
                </AppButton>
                <AppButton variant="text" size="small" @click="choose(null)">
                    {{ $t('common.cancel') }}
                </AppButton>
                <AppButton
                    variant="flat"
                    color="primary"
                    size="small"
                    :disabled="!binding || !!problem"
                    @click="choose(binding)"
                >
                    {{ $t('common.save') }}
                </AppButton>
            </div>
        </div>
    </dialog>
</template>

<script setup lang="ts">
// Listens for the next key combination, then offers Retry / Cancel / Save. Resolves
// the binding to save, or null. Escape cancels; it is reserved anyway.
import { computed, ref, useId, useTemplateRef } from 'vue'
import {
    IS_MAC,
    bindingFromEvent,
    formatBinding,
    heldModifiers,
    isModifierKey,
} from '../../composables/shortcuts'
import {
    isDevToolsBinding,
    isReservedBinding,
    isTabFocusBinding,
    shortcutConflicts,
    type ShortcutAction,
} from '../../shared/shortcuts'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import { formatList, t } from '../../i18n'
import AppButton from '../ui/AppButton.vue'

// Names the dialog by its heading; useId since a page can mount more than one.
const titleId = useId()

const deviceStore = useDeviceSettingsStore()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const box = useTemplateRef<HTMLElement>('box')

const action = ref<ShortcutAction | null>(null)
const binding = ref<string | null>(null)
const unreadable = ref(false)
/** The modifiers down so far, before a key completes the binding. */
const held = ref<string | null>(null)

const problem = computed(() => {
    if (unreadable.value) return t('settings.shortcutMapDialog.unreadable')
    if (!binding.value || !isReservedBinding(binding.value, IS_MAC, import.meta.env.DEV))
        return null
    if (isTabFocusBinding(binding.value, IS_MAC))
        return t('settings.shortcutMapDialog.reservedTabFocus')
    return isDevToolsBinding(binding.value, IS_MAC)
        ? t('settings.shortcutMapDialog.reservedDevTools')
        : t('settings.shortcutMapDialog.reservedTyping')
})

const conflicts = computed(() =>
    action.value && binding.value
        ? shortcutConflicts(deviceStore.shortcutBindings, action.value.id, binding.value)
        : [],
)
const conflictNames = computed(() =>
    formatList(
        conflicts.value.map((a) => t('settings.shortcutMapDialog.quoted', { action: a.label })),
    ),
)

function capture(event: KeyboardEvent) {
    if (binding.value || event.key === 'Escape') return
    if (isModifierKey(event)) {
        held.value = heldModifiers(event)
        return
    }
    event.preventDefault()
    event.stopPropagation()
    const read = bindingFromEvent(event)
    unreadable.value = !read
    binding.value = read
}

function release(event: KeyboardEvent) {
    if (!binding.value) held.value = heldModifiers(event)
}

function retry() {
    binding.value = null
    unreadable.value = false
    held.value = null
    box.value?.focus()
}

let resolve: ((binding: string | null) => void) | null = null

function settle(result: string | null) {
    resolve?.(result)
    resolve = null
}

function choose(result: string | null) {
    settle(result)
    dialog.value?.close() // its @close then finds nothing left to settle
}

function ask(next: ShortcutAction): Promise<string | null> {
    settle(null)
    action.value = next
    dialog.value?.showModal()
    retry()
    return new Promise((r) => (resolve = r))
}

defineExpose({ ask })
</script>
