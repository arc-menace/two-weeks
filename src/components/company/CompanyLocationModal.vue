<template>
    <dialog
        ref="dialog"
        :aria-labelledby="titleId"
        class="bg-raised text-ink m-auto w-[min(28rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        @close="open = false"
        @keydown="onKeydown"
        @cancel="onCancel"
    >
        <form class="flex flex-col gap-4 p-5" @submit.prevent="submit">
            <div class="flex items-center gap-2">
                <h2 :id="titleId" class="text-lg font-semibold">
                    {{
                        editing
                            ? $t('company.locationModal.editTitle')
                            : $t('company.locationModal.newTitle')
                    }}
                </h2>
                <ConfirmButton
                    v-if="editing"
                    class="ms-auto"
                    :label="$t('company.locationModal.delete')"
                    :prompt="$t('company.locationModal.deletePrompt')"
                    :confirm-label="$t('common.delete')"
                    :busy="deleting"
                    @confirm="remove"
                >
                    <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                </ConfirmButton>
            </div>

            <TextField
                id="company-location-address"
                v-model="draft.address"
                :label="$t('company.locationModal.address')"
                :placeholder="$t('company.locationModal.addressPlaceholder')"
            />
            <TextField
                id="company-location-label"
                v-model="draft.label"
                :label="$t('company.locationModal.name')"
                :placeholder="$t('company.locationModal.namePlaceholder')"
            />
            <div class="flex flex-wrap gap-4">
                <TextField
                    id="company-location-minutes"
                    v-model="draft.commuteMinutes"
                    type="number"
                    :label="$t('company.locationModal.commute')"
                    :suffix="$t('company.locationModal.minutesSuffix')"
                    input-class="w-24"
                    min="0"
                    :max="MAX_COMMUTE_MINUTES"
                    :error="commuteMinutesProblem(draft) ?? undefined"
                />
                <TextField
                    id="company-location-miles"
                    v-model="draft.commuteMiles"
                    type="number"
                    :label="$t('company.locationModal.distance')"
                    :suffix="$t('company.locationModal.milesSuffix')"
                    input-class="w-24"
                    min="0"
                    :max="MAX_COMMUTE_MILES"
                    :error="commuteMilesProblem(draft) ?? undefined"
                />
            </div>
            <ChangedOutsideBar v-if="changedOutside" @reload="reload" />
            <p v-if="error" role="alert" class="text-danger m-0 text-sm">{{ error }}</p>

            <div class="flex justify-end gap-2">
                <AppButton
                    variant="text"
                    size="small"
                    type="button"
                    :disabled="saving"
                    @click="close"
                >
                    {{ $t('common.cancel') }}
                </AppButton>
                <AppButton
                    variant="tonal"
                    size="small"
                    type="submit"
                    color="primary"
                    :loading="saving"
                    :disabled="!!companyLocationDraftProblem(draft)"
                >
                    {{ $t('common.save') }}
                </AppButton>
            </div>
        </form>
        <ConfirmDialog ref="discardConfirm" />
    </dialog>
</template>

<script setup lang="ts">
// Adds or edits one of a company's offices (sc-322). Opened from the company
// page and from a listing's location picker, which picks the new one.
import { computed, ref, useId, useTemplateRef, watch } from 'vue'

import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import ConfirmDialog from '../ui/ConfirmDialog.vue'
import TextField from '../ui/TextField.vue'
import IconTrash from '../../assets/icons/trash.svg?component'
import { useEscapeDiscard } from '../../composables/escapeDiscard'
import { ipcErrorMessage } from '../../composables/ipcError'
import { sameDraft } from '../../drafts/journalDraft'
import { useOutsideChange } from '../../composables/outsideChange'
import {
    commuteMilesProblem,
    commuteMinutesProblem,
    companyLocationDraftOf,
    companyLocationDraftProblem,
    companyLocationFromDraft,
} from '../../drafts/companyLocationDraft'
import { MAX_COMMUTE_MILES, MAX_COMMUTE_MINUTES } from '../../shared/commute'
import { useCompanyStore } from '../../store/companies'
import AppButton from '../ui/AppButton.vue'

// Names the dialog by its heading; useId since a page can mount more than one.
const titleId = useId()

const open = defineModel<boolean>({ required: true })
const props = defineProps<{
    companyId: string
    /** Null adds a new location. */
    locationId: string | null
}>()
const emit = defineEmits<{ saved: [id: string] }>()

const companyStore = useCompanyStore()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')

const existing = computed(
    () => companyStore.locations.find((l) => l.id === props.locationId) ?? null,
)
/** Fixed when the modal opens, so deleting doesn't retitle it as it closes. */
const editing = ref(false)
const draft = ref(companyLocationDraftOf(null))
const saving = ref(false)
const deleting = ref(false)
const error = ref<string | null>(null)

// An edit follows a change from outside to its location; a new one has no row to change.
const outside = useOutsideChange({
    draft: computed({
        get: () => (open.value && editing.value ? draft.value : null),
        set: (d) => d && (draft.value = d),
    }),
    current: () => (existing.value ? companyLocationDraftOf(existing.value) : null),
    saving: () => saving.value,
})
const { changedOutside, reload } = outside

const close = () => dialog.value?.close()

// An edit compares with the row it follows, so a change from outside alone isn't the user's.
const { onKeydown, onCancel } = useEscapeDiscard({
    dirty: () =>
        editing.value
            ? outside.edited.value
            : !sameDraft(draft.value, companyLocationDraftOf(null)),
    busy: () => saving.value || deleting.value,
})

// showModal() is imperative, so the open state is pushed at the element. Each
// opening starts from the saved location, or blank.
watch(open, (isOpen) => {
    if (isOpen) {
        draft.value = companyLocationDraftOf(existing.value)
        editing.value = !!existing.value
        if (editing.value) outside.opened(draft.value)
        else outside.closed()
        error.value = null
        dialog.value?.showModal()
    } else if (dialog.value?.open) {
        dialog.value.close()
    }
})

async function submit() {
    if (companyLocationDraftProblem(draft.value) || saving.value) return
    saving.value = true
    error.value = null
    try {
        const values = companyLocationFromDraft(outside.rebased(draft.value).draft)
        const id = existing.value
            ? (await companyStore.updateLocation({ id: existing.value.id, ...values })).id
            : await companyStore.createLocation({ companyId: props.companyId, ...values })
        emit('saved', id)
        close()
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        saving.value = false
    }
}

async function remove() {
    if (!existing.value) return
    deleting.value = true
    try {
        await companyStore.deleteLocation(existing.value.id)
        close()
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        deleting.value = false
    }
}
</script>
