<template>
    <!-- Native <dialog> like ExportEventsDialog: focus trap, inert backdrop and Escape come with showModal(). -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto w-[min(32rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        aria-labelledby="job-search-activity-title"
        @keydown="onKeydown"
        @cancel="onCancel"
    >
        <form class="flex flex-col gap-4 p-5" @submit.prevent="save">
            <h2 id="job-search-activity-title" class="text-lg font-semibold">
                {{
                    editingId
                        ? $t('home.jobSearchActivityDialog.editTitle')
                        : $t('home.jobSearchActivityDialog.logTitle')
                }}
            </h2>

            <div class="grid grid-cols-2 gap-x-4 gap-y-3">
                <div class="col-span-2">
                    <SelectField
                        id="job-search-activity-kind"
                        v-model="draft.kind"
                        :label="$t('home.jobSearchActivityDialog.type')"
                        :options="JOB_SEARCH_ACTIVITY_KIND_OPTIONS"
                    />
                    <p class="text-ink-faint mt-1 text-xs">
                        {{ JOB_SEARCH_ACTIVITY_HINTS[draft.kind] }}
                    </p>
                </div>

                <TextField
                    id="job-search-activity-name"
                    v-model="draft.name"
                    class="col-span-2"
                    :label="$t('home.jobSearchActivityDialog.name')"
                    :placeholder="$t('home.jobSearchActivityDialog.namePlaceholder')"
                />

                <TextField
                    id="job-search-activity-date"
                    v-model="draft.eventDate"
                    type="date"
                    :label="$t('home.jobSearchActivityDialog.date')"
                />
                <SelectField
                    id="job-search-activity-contact-method"
                    v-model="draft.contactMethod"
                    :label="$t('home.jobSearchActivityDialog.contactMethod')"
                    :options="CONTACT_METHOD_SELECT_OPTIONS"
                />

                <TextField
                    id="job-search-activity-location"
                    v-model="draft.location"
                    class="col-span-2"
                    :label="$t('home.jobSearchActivityDialog.location')"
                    :placeholder="$t('home.jobSearchActivityDialog.locationPlaceholder')"
                />
                <TextField
                    id="job-search-activity-contact"
                    v-model="draft.contact"
                    class="col-span-2"
                    :label="$t('home.jobSearchActivityDialog.contact')"
                />
                <AutoGrowTextarea
                    id="job-search-activity-notes"
                    v-model="draft.notes"
                    class="col-span-2"
                    :label="$t('home.jobSearchActivityDialog.notes')"
                    :hint="$t('home.jobSearchActivityDialog.notesHint')"
                    :min-rows="2"
                    :max-rows="6"
                />
            </div>

            <!-- Only the failed save is an alert; the draft's problem shows once a save is tried. -->
            <p v-if="error" class="text-danger text-xs" role="alert">{{ error }}</p>
            <p v-else-if="shownProblem" class="text-danger text-xs">{{ shownProblem }}</p>

            <div class="flex items-center gap-2">
                <ConfirmButton
                    v-if="editingId"
                    :label="$t('home.jobSearchActivityDialog.delete')"
                    :prompt="$t('home.jobSearchActivityDialog.deletePrompt')"
                    :confirm-label="$t('common.delete')"
                    :cancel-label="$t('common.keep')"
                    :busy="busy"
                    :disabled="busy"
                    @confirm="remove"
                >
                    <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                </ConfirmButton>
                <!-- Like Escape, waits for a save in flight so its failure shows (sc-654). -->
                <AppButton
                    class="ms-auto"
                    variant="text"
                    size="small"
                    :disabled="busy"
                    @click="close"
                >
                    {{ $t('common.cancel') }}
                </AppButton>
                <AppButton type="submit" color="primary" size="small" :loading="busy">
                    {{
                        editingId ? $t('common.save') : $t('home.jobSearchActivityDialog.logTitle')
                    }}
                </AppButton>
            </div>
        </form>
        <ConfirmDialog ref="discardConfirm" />
    </dialog>
</template>

<script setup lang="ts">
// Logs or edits a work search activity that belongs to no application (sc-499).
import { computed, ref, useTemplateRef } from 'vue'
import AppButton from '../ui/AppButton.vue'
import AutoGrowTextarea from '../ui/AutoGrowTextarea.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import ConfirmDialog from '../ui/ConfirmDialog.vue'
import IconTrash from '../../assets/icons/trash.svg?component'
import SelectField from '../ui/SelectField.vue'
import TextField from '../ui/TextField.vue'
import { useEscapeDiscard } from '../../composables/escapeDiscard'
import { ipcErrorMessage } from '../../composables/ipcError'
import {
    activityDraftFields,
    activityDraftOf,
    activityDraftProblem,
    newActivityDraft,
    type JobSearchActivityDraft,
} from '../../drafts/jobSearchActivityDraft'
import type { JobSearchActivity } from '../../models'
import { CONTACT_METHOD_SELECT_OPTIONS } from '../../shared/contactMethod'
import {
    JOB_SEARCH_ACTIVITY_HINTS,
    JOB_SEARCH_ACTIVITY_KIND_OPTIONS,
} from '../../shared/jobSearchActivity'
import { useJobSearchActivityStore } from '../../store/jobSearchActivities'

const props = defineProps<{ jobSearchId: string; now: Date }>()

const store = useJobSearchActivityStore()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const draft = ref<JobSearchActivityDraft>(newActivityDraft(props.now))
const editingId = ref<string | null>(null)
const busy = ref(false)
const error = ref<string | null>(null)
// The problem shows once a save is tried, not while the form is still blank.
const tried = ref(false)

const shownProblem = computed(() => (tried.value ? activityDraftProblem(draft.value) : null))

/** The draft as it opened, serialized. */
let openedForm = ''

/** Blank for a new activity, or filled from one to edit. */
function open(activity?: JobSearchActivity) {
    draft.value = activity ? activityDraftOf(activity) : newActivityDraft(props.now)
    openedForm = JSON.stringify(draft.value)
    editingId.value = activity?.id ?? null
    error.value = null
    tried.value = false
    dialog.value?.showModal()
}

const { onKeydown, onCancel } = useEscapeDiscard({
    dirty: () => JSON.stringify(draft.value) !== openedForm,
    busy: () => busy.value,
})

function close() {
    dialog.value?.close()
}

async function run(write: () => Promise<unknown>) {
    busy.value = true
    error.value = null
    try {
        await write()
        close()
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        busy.value = false
    }
}

async function save() {
    tried.value = true
    if (busy.value || activityDraftProblem(draft.value)) return
    const fields = activityDraftFields(draft.value)
    const id = editingId.value
    await run(() =>
        id
            ? store.updateActivity({ ...fields, id })
            : store.createActivity({ ...fields, jobSearchId: props.jobSearchId }),
    )
}

async function remove() {
    const id = editingId.value
    if (!id || busy.value) return
    await run(() => store.deleteActivity(id))
}

defineExpose({ open })
</script>
