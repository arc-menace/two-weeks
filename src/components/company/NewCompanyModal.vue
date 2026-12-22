<template>
    <!-- Native <dialog>: showModal() brings the focus trap, the inert backdrop
         and Escape-to-close with it, all of which a hand-rolled overlay would
         have to reimplement. -->
    <dialog
        ref="dialog"
        :aria-labelledby="titleId"
        class="bg-raised text-ink m-auto w-[min(26rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        @close="onClose"
        @keydown="onKeydown"
        @cancel="onCancel"
    >
        <form class="flex flex-col gap-4 p-5" @submit.prevent="submit">
            <h2 :id="titleId" class="text-lg font-semibold">
                {{ $t('company.newCompanyModal.title') }}
            </h2>

            <TextField
                id="new-company-url"
                v-model="url"
                :label="$t('company.newCompanyModal.website')"
                type="url"
                :placeholder="$t('company.newCompanyModal.websitePlaceholder')"
                @focusout="lookUpName"
                @input="onPaste"
            >
                <template #trailing>
                    <ProgressRing
                        v-if="lookingUp"
                        :size="16"
                        :width="2"
                        :aria-label="$t('company.newCompanyModal.readingWebsite')"
                    />
                </template>
            </TextField>
            <TextField
                id="new-company-name"
                v-model="name"
                :label="$t('company.newCompanyModal.name')"
                :placeholder="hostName ?? $t('company.newCompanyModal.namePlaceholder')"
                :error="error"
            />
            <p v-if="existing" class="text-ink-soft -mt-2 text-xs">
                {{ $t('company.newCompanyModal.existing', { name: existing.name }) }}
            </p>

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
                    :loading="saving"
                    color="primary"
                    :disabled="!finalName"
                >
                    {{
                        existing
                            ? $t('company.newCompanyModal.open', { name: existing.name })
                            : $t('company.newCompanyModal.create')
                    }}
                </AppButton>
            </div>
        </form>
        <ConfirmDialog ref="discardConfirm" />
    </dialog>
</template>

<script setup lang="ts">
import { computed, ref, useId, useTemplateRef, watch } from 'vue'

import TextField from '../ui/TextField.vue'
import { findCompanyByHost, nameFromHost } from '../../shared/companyHost'
import { findCompanyByName } from '../../shared/companyName'
import { ipcErrorMessage } from '../../composables/ipcError'
import { onPasted } from '../../composables/paste'
import { toSiteUrl } from '../../shared/externalLink'
import { useCompanyStore } from '../../store/companies'
import { useEscapeDiscard } from '../../composables/escapeDiscard'
import AppButton from '../ui/AppButton.vue'
import ConfirmDialog from '../ui/ConfirmDialog.vue'
import ProgressRing from '../ui/ProgressRing.vue'

// Names the dialog by its heading; useId since a page can mount more than one.
const titleId = useId()

const open = defineModel<boolean>({ required: true })
/** The new company, or the existing one the name matched. */
const emit = defineEmits<{ chosen: [id: string] }>()

const companyStore = useCompanyStore()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')

const name = ref('')
const url = ref('')
const saving = ref(false)
const error = ref<string | undefined>(undefined)

const siteUrl = computed(() => (toSiteUrl(url.value) ? url.value.trim() : null))
const hostName = computed(() => nameFromHost(siteUrl.value))
/** A blank name falls back to the host, so a slow or failed lookup never blocks Create. */
const finalName = computed(() => name.value.trim() || hostName.value || '')
const existing = computed(
    () =>
        findCompanyByName(companyStore.companies, finalName.value) ??
        (siteUrl.value ? findCompanyByHost(companyStore.companies, siteUrl.value) : null),
)

// The name the lookup filled in, so the next lookup may replace it but never a typed one.
let prefilled: string | null = null
let lookupId: string | null = null
const lookingUp = ref(false)

function cancelLookup() {
    if (lookupId) void window.api.cancelReadCompanySiteName(lookupId)
    lookupId = null
    lookingUp.value = false
}

async function lookUpName() {
    const target = siteUrl.value
    if (!target || (name.value.trim() && name.value !== prefilled)) return
    cancelLookup()
    const id = crypto.randomUUID()
    lookupId = id
    lookingUp.value = true
    let found: string | null = null
    try {
        found = await window.api.readCompanySiteName(id, target)
    } catch {
        // The host placeholder already covers a site that can't be read.
    }
    if (lookupId !== id) return
    lookupId = null
    lookingUp.value = false
    const fill = found ?? nameFromHost(target)
    if (fill && (!name.value.trim() || name.value === prefilled)) {
        name.value = fill
        prefilled = fill
    }
}

// lookUpName catches its own failure, so nothing waits on it
const onPaste = onPasted(() => void lookUpName())

function reset() {
    cancelLookup()
    name.value = ''
    url.value = ''
    prefilled = null
    error.value = undefined
    saving.value = false
}

function onClose() {
    cancelLookup()
    open.value = false
}

// Opens blank every time, so anything in the boxes is typed.
const { onKeydown, onCancel } = useEscapeDiscard({
    dirty: () => !!(name.value.trim() || url.value.trim()),
    busy: () => saving.value,
})

function close() {
    dialog.value?.close() // the @close handler is what clears `open`
}

// showModal()/close() are imperative, so the open state has to be pushed at the
// element rather than bound to it. Opening always starts from a blank form:
// a cancelled name should not be sitting there next time.
watch(open, (isOpen) => {
    if (isOpen) {
        reset()
        dialog.value?.showModal()
    } else if (dialog.value?.open) {
        dialog.value.close()
    }
})

async function submit() {
    const trimmed = finalName.value
    if (!trimmed || saving.value) return
    cancelLookup()

    if (existing.value) {
        emit('chosen', existing.value.id)
        close()
        return
    }

    saving.value = true
    error.value = undefined
    try {
        const id = await companyStore.createCompany({
            name: trimmed,
            url: siteUrl.value,
            description: null,
            phone: null,
            reviewsUrl: null,
            reviewsRating: null,
        })
        // The profile runs when the details page opens; the logo has no such cue.
        if (siteUrl.value) void companyStore.resolveCompanyLogo(id).catch(() => {})
        emit('chosen', id)
        close()
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        saving.value = false
    }
}
</script>
