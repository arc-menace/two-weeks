<template>
    <!-- Native <dialog>, like NewCompanyModal: showModal() brings the focus
         trap, inert backdrop and Escape-to-close. A modal rather than inline
         editing because one person can be a reference on several jobs.
         With no contactId it makes a new contact instead. -->
    <dialog
        ref="dialog"
        :aria-labelledby="titleId"
        class="bg-raised text-ink m-auto w-[min(40rem,92vw)] overflow-hidden border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        @close="open = false"
        @keydown="onKeydown"
        @cancel="onCancel"
    >
        <!-- Only the fields scroll; who it is and the actions stay put. -->
        <form
            v-if="draft && (isNew || contact)"
            class="flex max-h-[calc(100vh-4rem)] flex-col"
            @submit.prevent="save"
        >
            <header
                class="border-line flex flex-none flex-col gap-3 border-b px-5 pt-5 pb-2 [border-bottom-style:solid]"
            >
                <div class="flex items-start gap-4">
                    <h2 v-if="!contact" :id="titleId" class="text-lg font-semibold">
                        {{ $t('company.contactModal.newTitle') }}
                    </h2>
                    <div v-else class="flex min-w-0 items-center gap-4">
                        <ContactAvatar :contact="contact" :size="64" />
                        <div class="flex min-w-0 flex-col gap-2">
                            <h2 :id="titleId" class="truncate text-lg font-semibold">
                                {{ contactFullName(contact) }}
                            </h2>
                            <div class="flex flex-wrap items-center gap-2">
                                <AppButton
                                    variant="tonal"
                                    size="small"
                                    type="button"
                                    :loading="photoBusy"
                                    @click="choosePhoto"
                                >
                                    {{ $t('company.contactModal.choosePhoto') }}
                                </AppButton>
                                <AppButton
                                    v-if="contact.photoFileName"
                                    variant="tonal"
                                    size="small"
                                    type="button"
                                    :disabled="photoBusy"
                                    @click="removePhoto"
                                >
                                    {{ $t('common.remove') }}
                                </AppButton>
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        class="text-ink-soft hover:text-ink -me-1 ms-auto cursor-pointer rounded-md border-0 bg-transparent p-1.5"
                        :aria-label="$t('common.close')"
                        :title="$t('common.close')"
                        @click="close"
                    >
                        <IconXmark class="h-4 w-4" aria-hidden="true" />
                    </button>
                </div>

                <div class="flex flex-col gap-1">
                    <div class="flex flex-wrap items-center gap-2">
                        <ConfirmButton
                            v-if="!isNew"
                            :label="$t('company.contactModal.delete')"
                            :prompt="deletePrompt"
                            :confirm-label="$t('common.delete')"
                            :cancel-label="$t('common.keep')"
                            :busy="deleting"
                            :disabled="saving"
                            @confirm="remove"
                        >
                            <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                        </ConfirmButton>
                        <span class="ms-auto flex items-center gap-2">
                            <AppButton
                                variant="tonal"
                                size="small"
                                type="button"
                                :disabled="!dirty || saving"
                                @click="revert"
                            >
                                {{ $t('company.contactModal.revert') }}
                            </AppButton>
                            <AppButton
                                variant="flat"
                                color="primary"
                                size="small"
                                type="submit"
                                :loading="saving"
                                :disabled="!dirty || !draft.firstName.trim()"
                            >
                                {{ $t('common.save') }}
                            </AppButton>
                        </span>
                    </div>
                    <ChangedOutsideBar v-if="changedOutside" @reload="reload" />
                    <p v-if="error" role="alert" class="text-danger text-sm">{{ error }}</p>
                </div>
            </header>

            <div class="flex min-h-0 flex-col gap-4 overflow-y-auto p-5">
                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <TextField
                        id="contact-first"
                        v-model="draft.firstName"
                        :label="$t('company.contactModal.firstName')"
                    />
                    <TextField
                        id="contact-last"
                        v-model="draft.lastName"
                        :label="$t('company.contactModal.lastName')"
                    />
                    <TextField
                        id="contact-title"
                        v-model="draft.jobTitle"
                        :label="$t('company.contactModal.jobTitle')"
                    />
                    <CompanyPicker
                        id="contact-company"
                        v-model="draft.companyId"
                        :label="$t('company.contactModal.worksAt')"
                    />
                    <TextField
                        id="contact-email"
                        v-model="draft.email"
                        :label="$t('company.contactModal.email')"
                        type="email"
                    />
                    <TextField
                        id="contact-phone"
                        v-model="draft.phone"
                        :label="$t('company.contactModal.phone')"
                        type="tel"
                    />
                    <TextField
                        id="contact-profile"
                        v-model="draft.profileUrl"
                        :label="$t('company.contactModal.profileUrl')"
                        :placeholder="$t('company.contactModal.profileUrlPlaceholder')"
                    />
                    <SelectField
                        id="contact-method"
                        v-model="draft.preferredContactMethod"
                        :label="$t('company.contactModal.preferredMethod')"
                        :options="methodOptions"
                    />
                </div>

                <ToggleSwitch
                    v-model="draft.agreedToBeReference"
                    :label="$t('company.contactModal.agreedToBeReference')"
                    label-side="end"
                    class="text-ink"
                />

                <AutoGrowTextarea
                    id="contact-notes"
                    v-model="draft.notes"
                    :label="$t('company.contactModal.notes')"
                    :placeholder="$t('company.contactModal.notesPlaceholder')"
                    :min-rows="2"
                    :max-rows="8"
                />
            </div>
        </form>
        <ConfirmDialog ref="discardConfirm" />
    </dialog>
</template>

<script setup lang="ts">
import { computed, ref, useId, useTemplateRef, watch } from 'vue'

import AutoGrowTextarea from '../ui/AutoGrowTextarea.vue'
import CompanyPicker from './CompanyPicker.vue'
import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import ConfirmDialog from '../ui/ConfirmDialog.vue'
import ContactAvatar from './ContactAvatar.vue'
import SelectField from '../ui/SelectField.vue'
import TextField from '../ui/TextField.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import IconTrash from '../../assets/icons/trash.svg?component'
import IconXmark from '../../assets/icons/xmark.svg?component'
import {
    contactDraftOf,
    contactFromDraft,
    emptyContactDraft,
    newContactFromDraft,
    type ContactDraft,
} from '../../drafts/contactDraft'
import { sameDraft } from '../../drafts/journalDraft'
import { neighbourFocus } from '../../composables/deleteFocus'
import { useEscapeDiscard } from '../../composables/escapeDiscard'
import { ipcErrorMessage } from '../../composables/ipcError'
import { useOutsideChange } from '../../composables/outsideChange'
import { formatNumber, t } from '../../i18n'
import { CONTACT_METHODS, contactFullName, contactMethodLabel } from '../../models'
import { useApplicationStore } from '../../store/applications'
import { useJournalStore } from '../../store/journal'
import AppButton from '../ui/AppButton.vue'

// Names the dialog by its heading; useId since a page can mount more than one.
const titleId = useId()

const props = defineProps<{
    contactId: string | null
    /** Where a new contact works. */
    companyId?: string | null
}>()
const open = defineModel<boolean>({ required: true })

const applicationStore = useApplicationStore()
const journalStore = useJournalStore()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')

const row = computed(() => journalStore.contacts.find((c) => c.id === props.contactId) ?? null)
/** The row, or as it last was once deleted, for the modal to show as it fades out. */
const contact = computed<typeof row.value>(
    (last) => row.value ?? (last?.id === props.contactId ? last : null) ?? null,
)
// From how it was opened, not whether the row still exists: an edited contact
// deleted while open must not turn into a new one on Save.
const isNew = computed(() => props.contactId === null)
const draft = ref<ContactDraft | null>(null)
const saving = ref(false)
const deleting = ref(false)
const photoBusy = ref(false)
const error = ref<string | null>(null)

/** Keeps an unrecognised stored value selectable rather than silently blanking it. */
const methodOptions = computed(() => {
    const values: string[] = ['', ...CONTACT_METHODS]
    const current = draft.value?.preferredContactMethod
    if (current && !values.includes(current)) values.push(current)
    return values.map((value) => ({
        value,
        label: value ? contactMethodLabel(value) : t('company.contactModal.noPreference'),
    }))
})

const referenceCount = computed(
    () =>
        journalStore.workExperiences.filter((e) =>
            e.references.some((r) => r.contact.id === props.contactId),
        ).length,
)
const applicationCount = computed(
    () =>
        applicationStore.applicationTrackers.filter((t) =>
            t.contacts.some((c) => c.contactId === props.contactId),
        ).length,
)
/** What Revert goes back to: the saved row, or a blank one for a new contact. */
const stored = () =>
    contact.value ? contactDraftOf(contact.value) : emptyContactDraft(props.companyId ?? null)
const dirty = computed(() => !!draft.value && !sameDraft(draft.value, stored()))

// An edit compares with the row it follows, so a change from outside alone isn't the user's.
const { onKeydown, onCancel } = useEscapeDiscard({
    dirty: () => (isNew.value ? dirty.value : outside.edited.value),
    busy: () => saving.value || deleting.value,
})

// An edit follows a change from outside to its contact; a new one has no row to change.
const outside = useOutsideChange({
    draft: computed({
        get: () => (open.value && !isNew.value ? draft.value : null),
        set: (d) => (draft.value = d),
    }),
    current: () => (row.value ? contactDraftOf(row.value) : null),
    saving: () => saving.value,
})
const { changedOutside, reload } = outside

function revert() {
    draft.value = stored()
    outside.opened(draft.value)
    error.value = null
}

const deletePrompt = computed(() => {
    const jobs = referenceCount.value
    const apps = applicationCount.value
    if (jobs > 0 && apps > 0) {
        return t('company.contactModal.deletePrompt.both', {
            jobs: t(
                'company.contactModal.deletePrompt.jobCount',
                { count: formatNumber(jobs) },
                jobs,
            ),
            applications: t(
                'company.contactModal.deletePrompt.applicationCount',
                { count: formatNumber(apps) },
                apps,
            ),
        })
    }
    if (jobs > 0) {
        return t('company.contactModal.deletePrompt.jobs', { count: formatNumber(jobs) }, jobs)
    }
    if (apps > 0) {
        return t(
            'company.contactModal.deletePrompt.applications',
            { count: formatNumber(apps) },
            apps,
        )
    }
    return t('company.contactModal.deletePrompt.plain')
})

/** What had focus when it opened: a contact's name in a list, whose neighbour takes focus after a delete. */
let opener: Element | null = null

// showModal()/close() are imperative, so the open state is pushed at the
// element. Opening always starts from the stored row: a cancelled edit should
// not be waiting next time.
watch(open, (isOpen) => {
    if (isOpen) {
        opener = document.activeElement
        draft.value = stored()
        outside.opened(draft.value)
        error.value = null
        deleting.value = false
        dialog.value?.showModal()
    } else if (dialog.value?.open) {
        dialog.value.close()
    }
})

// Deleted while open, by its own button or from elsewhere: nothing left to edit.
watch(row, (now) => {
    if (!now && !isNew.value) close()
})

function close() {
    dialog.value?.close() // the @close handler is what clears `open`
}

async function run(flag: typeof saving, action: () => Promise<unknown>) {
    flag.value = true
    error.value = null
    try {
        await action()
        return true
    } catch (err) {
        error.value = ipcErrorMessage(err)
        return false
    } finally {
        flag.value = false
    }
}

async function save() {
    const current = row.value
    if (!draft.value || !draft.value.firstName.trim() || saving.value) return
    // Only the fields the user changed, on top of the contact as it is now.
    const edited = outside.rebased(draft.value).draft
    if (!isNew.value && !current) return
    const action = current
        ? () => journalStore.updateContact(contactFromDraft(current.id, edited))
        : () => journalStore.createContact(newContactFromDraft(edited))
    if (await run(saving, action)) close()
}

// Photo actions write straight away, like the company logo buttons: they go
// through their own channels and are not part of the draft.
const choosePhoto = () => run(photoBusy, () => journalStore.pickContactPhoto(props.contactId!))
const removePhoto = () => run(photoBusy, () => journalStore.clearContactPhoto(props.contactId!))

async function remove() {
    // Only from the deleted contact's own row: a modal opened another way has no neighbour to hand to.
    const focusNext = neighbourFocus(
        opener?.closest(`[data-focus-row="${CSS.escape(props.contactId!)}"]`),
    )
    if (!(await run(deleting, () => journalStore.deleteContact(props.contactId!)))) return
    close()
    await focusNext()
}
</script>
