<template>
    <!-- Native <dialog> for the same reasons as NewCompanyModal: focus trap, inert backdrop and
         Escape come with showModal(). The browser caps a dialog at the window's height, so in a
         short window the form scrolls between the title and the buttons rather than running
         past the box. Its lists are popovers in the top layer, which a scroll box doesn't clip.
         Escape waits for a write in flight, so its failure shows: on the key as well as `cancel`,
         which Chromium lets a page refuse only once per user activation. -->
    <dialog
        ref="dialog"
        :aria-labelledby="titleId"
        class="bg-raised text-ink m-auto w-[min(36rem,94vw)] overflow-hidden border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        @keydown.esc="busy && $event.preventDefault()"
        @cancel="busy && $event.preventDefault()"
        @close="afterFade(dialog, () => (pending = null))"
    >
        <div v-if="pending" class="flex max-h-[calc(100vh-4rem)] flex-col">
            <h2 :id="titleId" class="px-5 pt-5 pb-3 text-lg font-semibold">{{ heading }}</h2>

            <!-- The right margin insets the scrollbar from the dialog's edge; with pe-3 the
                 content still lines up with the title's px-5. The top padding is room for
                 focus rings. -->
            <div
                class="me-page-gap flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto ps-5 pe-3 pt-1 pb-4"
            >
                <template v-if="pending.step === 'back'">
                    <p class="text-ink-soft m-0 text-sm">
                        {{
                            $t(
                                'application.boardDrop.backMessage',
                                {
                                    count: formatNumber(pending.laterIds.length),
                                    status: pending.status.status,
                                },
                                pending.laterIds.length,
                            )
                        }}
                    </p>
                    <p v-if="error" role="alert" class="text-danger m-0 text-sm">{{ error }}</p>
                </template>
                <StatusEventEditor
                    v-else
                    v-model="pending.draft"
                    :form-id="formId"
                    :options="settingsStore.applicationStatusOptions"
                    :auto-complete="userStore.autoCompleteStatuses"
                    :tracker-id="pending.trackerId"
                    is-new
                    :saving="busy"
                    :error="error"
                    @save="saveEvent"
                    @cancel="close"
                />
            </div>

            <!-- Outside the scroll box, so the buttons stay in reach however long the form is. -->
            <div
                class="border-line flex flex-wrap items-center justify-end gap-2 border-0 border-t-[1px] border-solid px-5 py-3"
            >
                <template v-if="pending.step === 'back'">
                    <AppButton variant="text" size="small" :disabled="busy" @click="close">
                        {{ $t('common.cancel') }}
                    </AppButton>
                    <AppButton variant="text" size="small" :disabled="busy" @click="addInstead">
                        {{ $t('application.boardDrop.addInstead') }}
                    </AppButton>
                    <AppButton
                        variant="tonal"
                        size="small"
                        color="error"
                        :loading="busy"
                        @click="removeLater"
                    >
                        <IconTrash class="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
                        {{
                            $t(
                                'application.boardDrop.removeLater',
                                { count: formatNumber(pending.laterIds.length) },
                                pending.laterIds.length,
                            )
                        }}
                    </AppButton>
                </template>
                <template v-else>
                    <label class="me-auto flex cursor-pointer items-center gap-2 text-sm">
                        <input v-model="dontAsk" type="checkbox" class="accent-brand-500" />
                        {{ $t('application.boardDrop.dontAsk') }}
                    </label>
                    <AppButton variant="text" size="small" :disabled="busy" @click="close">
                        {{ $t('common.cancel') }}
                    </AppButton>
                    <AppButton
                        color="primary"
                        size="small"
                        type="submit"
                        :form="formId"
                        :loading="busy"
                        :disabled="!pending.draft.status.trim()"
                    >
                        {{ $t('application.statusEventEditor.addEvent') }}
                    </AppButton>
                </template>
            </div>
        </div>
    </dialog>
</template>

<script setup lang="ts">
// What a card dropped on another column does. A column is the current status, so a move is a
// change to the timeline: a new event the user sets up here (or, once they say not to ask,
// one written as it stands), or, for a drop back onto Saved or Applied, taking the later events
// off instead.
import { computed, ref, useId, useTemplateRef } from 'vue'

import IconTrash from '../../assets/icons/trash.svg?component'
import { afterFade } from '../../composables/afterFade'
import { statusKey, type CurrentStatusOption } from '../../composables/applicationFilter'
import { useBusy } from '../../composables/busy'
import { ipcErrorMessage } from '../../composables/ipcError'
import { sentResumePick, takesResumeSent, type ResumeSentPick } from '../../drafts/resumeSent'
import { draftFields, newStatusDraft, type StatusDraft } from '../../drafts/statusDraft'
import { formatNumber, t } from '../../i18n'
import { compareStatuses, dateSlot, isStatusComplete } from '../../shared/applicationStatus'
import { useApplicationStore } from '../../store/applications'
import { useSettingsStore } from '../../store/settings'
import { useUserStore } from '../../store/user'
import AppButton from '../ui/AppButton.vue'
import StatusEventEditor from './StatusEventEditor.vue'

/** Set by "Don't ask again": drops then write the event without this dialog. */
const quick = defineModel<boolean>('quick', { required: true })

/** The event was written, but something after it wasn't; the dialog has closed by then. */
const emit = defineEmits<{ 'saved-with-error': [message: string] }>()

const applicationStore = useApplicationStore()
const settingsStore = useSettingsStore()
const userStore = useUserStore()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const titleId = useId()
/** Ties the footer's Add to the event form, which is up in the scroll box. */
const formId = `board-drop-event-${titleId}`

type Pending = { trackerId: string; status: CurrentStatusOption } & (
    | { step: 'back'; stepId: string; laterIds: string[] }
    | { step: 'event'; draft: StatusDraft; resumeStart: ResumeSentPick | null }
)
const pending = ref<Pending | null>(null)
const dontAsk = ref(false)
const { busy, error, run } = useBusy()

const heading = computed(() => {
    const p = pending.value
    if (!p) return ''
    const title =
        applicationStore.trackerById.get(p.trackerId)?.jobListing.jobTitle.trim() ||
        t('application.tabs.untitled')
    return t(
        p.step === 'back' ? 'application.boardDrop.backTitle' : 'application.boardDrop.title',
        { title, status: p.status.status },
    )
})

/**
 * The column's status as an event that happened, marked done so it is current with auto-complete
 * off too. Dated today, unless a step is dated later: a dated event goes before those, where it
 * would not be the current status, so like the timeline's own Add it starts undated, and last.
 */
function draftFor(trackerId: string, status: CurrentStatusOption) {
    const resumeStart = sentResumePick(applicationStore.documentsOf(trackerId))
    const now = new Date()
    const steps = [...(applicationStore.trackerById.get(trackerId)?.statuses ?? [])].sort(
        compareStatuses,
    )
    const draft: StatusDraft = {
        ...newStatusDraft(now),
        ...(dateSlot(steps, now) < steps.length && { eventDate: '' }),
        status: status.status,
        icon: status.icon,
        color: status.color,
        kind: status.kind,
        completed: true,
        resumeSent: resumeStart,
    }
    return { draft, resumeStart }
}

/**
 * As the timeline's own Add writes one. Only the event's own failure rejects: once it is written
 * the move is done, so what follows it (a typed status kept as an option, the resume marked
 * sent) reports a failure through `saved-with-error` instead of leaving the form up, where a
 * second "Add event" would write the event twice.
 */
async function writeEvent(
    trackerId: string,
    draft: StatusDraft,
    resumeStart: ResumeSentPick | null,
) {
    await applicationStore.createApplicationTrackerStatus({
        ...draftFields(draft),
        applicationTrackerId: trackerId,
        compensationId: null,
    })
    const name = draft.status.trim()
    const known = settingsStore.applicationStatusOptions.some(
        (o) => o.status.toLowerCase() === name.toLowerCase(),
    )
    try {
        if (draft.createStatus && !known) {
            await settingsStore.createApplicationStatusOption({
                status: name,
                icon: draft.icon,
                color: draft.color,
                kind: draft.kind,
            })
        }
    } catch (err) {
        const reason = ipcErrorMessage(err)
        emit(
            'saved-with-error',
            t('application.timelineDetails.statusOptionFailed', { name, reason }),
        )
    }
    try {
        if (takesResumeSent(draft.kind))
            await applicationStore.setResumeSent(trackerId, draft.resumeSent, resumeStart)
    } catch (err) {
        const reason = ipcErrorMessage(err)
        emit('saved-with-error', t('application.timelineDetails.resumeSentFailed', { reason }))
    }
}

/** The step a drop back onto Saved or Applied returns to, when events follow it. */
function earlierStep(trackerId: string, status: CurrentStatusOption) {
    if (status.kind !== 'saved' && status.kind !== 'applied') return null
    const steps = [...(applicationStore.trackerById.get(trackerId)?.statuses ?? [])].sort(
        compareStatuses,
    )
    const now = new Date()
    const index = steps.findLastIndex(
        (s) =>
            statusKey(s.status) === status.key &&
            isStatusComplete(s, userStore.autoCompleteStatuses, now),
    )
    if (index === -1 || index === steps.length - 1) return null
    return { stepId: steps[index].id, laterIds: steps.slice(index + 1).map((s) => s.id) }
}

function show(next: Pending) {
    error.value = null
    dontAsk.value = false
    pending.value = next
    if (!dialog.value?.open) dialog.value?.showModal()
}

function close() {
    dialog.value?.close()
}

function askEvent(trackerId: string, status: CurrentStatusOption) {
    show({ step: 'event', trackerId, status, ...draftFor(trackerId, status) })
}

/**
 * A card dropped on `status`'s column. Rejects only for an event written without asking, which
 * has no dialog to show its error in.
 */
async function move(trackerId: string, status: CurrentStatusOption) {
    const earlier = earlierStep(trackerId, status)
    if (earlier) return show({ step: 'back', trackerId, status, ...earlier })
    if (!quick.value) return askEvent(trackerId, status)
    const { draft, resumeStart } = draftFor(trackerId, status)
    await writeEvent(trackerId, draft, resumeStart)
}

/** A new event at the end after all, set up or not as any other drop. */
async function addInstead() {
    const p = pending.value
    if (!p) return
    if (!quick.value) return askEvent(p.trackerId, p.status)
    await settle(() => {
        const { draft, resumeStart } = draftFor(p.trackerId, p.status)
        return writeEvent(p.trackerId, draft, resumeStart)
    })
}

async function removeLater() {
    const p = pending.value
    if (p?.step !== 'back') return
    await settle(() =>
        applicationStore.deleteApplicationTrackerStatusesAfter(p.trackerId, p.stepId, p.laterIds),
    )
}

async function saveEvent() {
    const p = pending.value
    if (p?.step !== 'event') return
    const saved = await settle(() => writeEvent(p.trackerId, p.draft, p.resumeStart))
    if (saved && dontAsk.value) quick.value = true
}

/** Closes on success; a failure stays up with its reason. */
async function settle(write: () => Promise<unknown>): Promise<boolean> {
    const ok = await run(write)
    if (ok) close()
    return ok
}

defineExpose({ move })
</script>
