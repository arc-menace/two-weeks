<template>
    <!-- Native <dialog> for the same reasons as NewCompanyModal: focus trap, inert backdrop and
         Escape come with showModal(). A fixed size, so the details scroll inside it as they do
         in a pane, and wide enough for their side column. The height leaves 3rem above it, so a
         short window's title strip and its window controls don't cover the header's buttons. -->
    <dialog
        ref="dialog"
        :aria-label="title"
        class="bg-raised text-ink m-auto h-[min(60rem,calc(100vh-6rem))] w-[min(80rem,94vw)] overflow-hidden border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        @keydown="onKeydown"
        @cancel="onCancel"
        @pointerdown="pressedOutside = isOutside($event) && !hasOpenPopover(dialog)"
        @click="onClick"
        @close="afterFade(dialog, () => (trackerId = null))"
    >
        <!-- Mounted only while open, so a closed modal holds no draft. -->
        <ApplicationTrackerDetails v-if="trackerId" ref="details" :tracker-id="trackerId" fill>
            <template #header-end>
                <AppButton
                    icon
                    variant="text"
                    size="small"
                    :aria-label="$t('common.close')"
                    :title="$t('common.close')"
                    @click="requestClose"
                >
                    <IconClose class="h-3.5 w-3.5" aria-hidden="true" />
                </AppButton>
            </template>
        </ApplicationTrackerDetails>
        <UnsavedChangesDialog ref="unsaved" />
    </dialog>
</template>

<script setup lang="ts">
// The board's way into an application: the details pane the tabs show, in a modal. Closing it
// treats unsaved edits as closing a tab does.
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'

import IconClose from '../../assets/icons/xmark.svg?component'
import { afterFade } from '../../composables/afterFade'
import { hasOpenPopover } from '../../composables/popoverFocus'
import { settleEdits } from '../../composables/settleEdits'
import { bindingFromEvent, isTypingTarget } from '../../composables/shortcuts'
import { redo, undo } from '../../composables/undo'
import { t } from '../../i18n'
import { useApplicationStore } from '../../store/applications'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import { useTabStore } from '../../store/tabs'
import AppButton from '../ui/AppButton.vue'
import UnsavedChangesDialog from '../ui/UnsavedChangesDialog.vue'
import ApplicationTrackerDetails from './ApplicationTrackerDetails.vue'

const applicationStore = useApplicationStore()
const deviceStore = useDeviceSettingsStore()
const tabStore = useTabStore()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const details = useTemplateRef<InstanceType<typeof ApplicationTrackerDetails>>('details')
const unsaved = useTemplateRef<InstanceType<typeof UnsavedChangesDialog>>('unsaved')

const trackerId = ref<string | null>(null)

const tracker = computed(() =>
    trackerId.value ? applicationStore.trackerById.get(trackerId.value) : undefined,
)
const title = computed(
    () => tracker.value?.jobListing.jobTitle.trim() || t('application.tabs.untitled'),
)

// Deleted, here or outside the window: there is nothing left to show.
watch(tracker, (found) => {
    if (trackerId.value && !found) dialog.value?.close()
})

// So an undo can't delete the application under its draft, as with the tabs.
watch(
    () => (details.value?.dirty ? trackerId.value : null),
    (id) => {
        tabStore.dirtyApplicationTabs = new Set(id ? [id] : [])
    },
)

// Not onUnmounted, which can run after the view replacing this one has set its own marks.
onBeforeUnmount(() => {
    tabStore.dirtyApplicationTabs = new Set()
})

/** A second ask while the prompt is up would drop the first one's answer. */
let settling = false

/** False when the user stays, or a save failed and its error needs to stay on screen. */
async function settle(): Promise<boolean> {
    if (settling) return false
    settling = true
    try {
        return await settleEdits(details.value ?? undefined, title.value, unsaved.value)
    } finally {
        settling = false
    }
}

/** Resolves to whether it closed. Already closed counts. */
async function requestClose(): Promise<boolean> {
    if (!dialog.value?.open) return true
    if (!(await settle())) return false
    dialog.value.close()
    return true
}

/** Another application's unsaved edits are settled first; it stays up if the user keeps them. */
async function open(id: string) {
    // Deleted since it was asked for: the watch above only sees one go, not one already gone.
    if (!applicationStore.trackerById.has(id)) return
    if (trackerId.value && !dialog.value?.open) {
        // Still fading out: emptied first, so edits dropped on closing don't come back.
        trackerId.value = null
        await nextTick()
    }
    if (trackerId.value && trackerId.value !== id && !(await settle())) return
    trackerId.value = id
    if (!dialog.value?.open) dialog.value?.showModal()
}

function onKeydown(event: KeyboardEvent) {
    // A dialog opened from the details takes its own keys.
    if ((event.target as Element).closest('dialog') !== dialog.value) return
    if (event.key === 'Escape') {
        // A field or form that used the key has prevented it; an open popover closes itself.
        // Focus stays on a popover's button, so the key's target can't tell that one is open.
        if (event.defaultPrevented || hasOpenPopover(dialog.value)) return
        // The key, not `cancel`, which Chromium lets a page refuse only once per user activation.
        event.preventDefault()
        void requestClose()
        return
    }
    // The page's shortcuts are off while a dialog is open, and these belong to the details:
    // without undo here, a step deleted by mistake would stay gone until the modal closed.
    if (event.defaultPrevented || event.isComposing) return
    const binding = bindingFromEvent(event)
    const bindings = deviceStore.shortcutBindings
    if (!binding) return
    if (binding === bindings['applications.save']) {
        event.preventDefault()
        if (details.value?.dirty) void details.value.save()
    } else if (binding === bindings['edit.undo'] || binding === bindings['edit.redo']) {
        // A text field keeps its own undo, as on the page.
        if (isTypingTarget(event.target)) return
        event.preventDefault()
        void (binding === bindings['edit.undo'] ? undo() : redo())
    }
}

/** The press began outside, so a selection dragged out of a field doesn't close it. One that closes an
 *  open popover doesn't count either, as with Escape. */
let pressedOutside = false

/** On the backdrop, which is the dialog itself but past its edges. */
function isOutside(event: MouseEvent) {
    const el = dialog.value
    if (!el || event.target !== el) return false
    const box = el.getBoundingClientRect()
    return (
        event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom
    )
}

// Not closedby="any", whose cancel Chromium may not let us refuse: that would skip the unsaved edits prompt.
function onClick(event: MouseEvent) {
    if (pressedOutside && isOutside(event)) void requestClose()
    pressedOutside = false
}

/** Any close request but Escape, handled above. */
function onCancel(event: Event) {
    if (event.target !== dialog.value) return
    event.preventDefault()
    void requestClose()
}

defineExpose({ open, requestClose })
</script>
