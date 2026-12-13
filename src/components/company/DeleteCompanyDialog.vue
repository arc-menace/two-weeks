<template>
    <!-- Native <dialog> like ConfirmDialog: focus trap, inert backdrop and Escape. -->
    <dialog
        ref="dialog"
        :aria-labelledby="titleId"
        :aria-describedby="`${titleId}-message`"
        class="bg-raised text-ink m-auto w-[min(28rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        @cancel="busy && $event.preventDefault()"
    >
        <form v-if="company" class="flex flex-col gap-4 p-5" @submit.prevent="remove">
            <h2 :id="titleId" class="text-lg font-semibold">
                {{ $t('company.deleteCompanyDialog.title', { name: company.name }) }}
            </h2>
            <div class="flex items-center gap-3">
                <p :id="`${titleId}-message`" class="text-ink-soft min-w-0 flex-1 text-sm">
                    {{ summary }}
                </p>
                <AppButton
                    v-if="trackers.length > 0 && !moving"
                    variant="flat"
                    color="primary"
                    size="small"
                    :disabled="busy"
                    @click="moving = true"
                >
                    {{ $t('company.deleteCompanyDialog.move') }}
                </AppButton>
            </div>

            <SearchPicker
                v-if="moving"
                id="delete-company-move-to"
                v-model="moveTo"
                v-model:term="term"
                :items="otherCompanies"
                :label="$t('company.deleteCompanyDialog.moveTo')"
                :placeholder="$t('company.deleteCompanyDialog.searchCompanies')"
                :allow-create="false"
            >
                <template #icon="{ item }">
                    <CompanyLogo
                        v-if="companyById(item.id)"
                        :company="companyById(item.id)!"
                        :size="20"
                    />
                </template>
            </SearchPicker>

            <p v-if="contactCount > 0" class="text-ink-soft text-sm">
                {{
                    $t(
                        'company.deleteCompanyDialog.contacts',
                        { count: formatNumber(contactCount) },
                        contactCount,
                    )
                }}
            </p>
            <p v-if="error" role="alert" class="text-danger text-sm">{{ error }}</p>

            <div class="flex justify-end gap-2">
                <AppButton variant="text" size="small" :disabled="busy" @click="close">
                    {{ $t('common.cancel') }}
                </AppButton>
                <AppButton variant="flat" color="error" size="small" type="submit" :loading="busy">
                    {{
                        moveTo
                            ? $t('company.deleteCompanyDialog.moveAndDelete')
                            : $t('common.delete')
                    }}
                </AppButton>
            </div>
        </form>
    </dialog>
</template>

<script setup lang="ts">
// Lives outside the page's v-if on the company: the delete removes it from the
// store before this finishes.
import { computed, ref, useId, useTemplateRef } from 'vue'

import CompanyLogo from './CompanyLogo.vue'
import SearchPicker from '../ui/SearchPicker.vue'
import { ipcErrorMessage } from '../../composables/ipcError'
import { useNow } from '../../composables/now'
import type { UndoEntry } from '../../composables/undo'
import { formatNumber, t } from '../../i18n'
import type { Company } from '../../models'
import { isApplicationOpen } from '../../shared/applicationStatus'
import { useApplicationStore } from '../../store/applications'
import { useCompanyStore } from '../../store/companies'
import { useJournalStore } from '../../store/journal'
import { useUserStore } from '../../store/user'
import AppButton from '../ui/AppButton.vue'

// Names the dialog by its heading; useId since a page can mount more than one.
const titleId = useId()

const emit = defineEmits<{ deleted: [undo: UndoEntry | null] }>()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const applicationStore = useApplicationStore()
const companyStore = useCompanyStore()
const journalStore = useJournalStore()
const userStore = useUserStore()
const now = useNow()

const company = ref<Company | null>(null)
/** Showing the "Move to" picker. With nothing picked, applications are left with no company. */
const moving = ref(false)
const moveTo = ref<string | null>(null)
const term = ref('')
const busy = ref(false)
const error = ref<string | null>(null)

/** Every search's, as the company or the agency, like the page's list. */
const trackers = computed(() => {
    const id = company.value?.id
    return applicationStore.applicationTrackers.filter(
        (t) => t.jobListing.company?.id === id || t.jobListing.hirer?.id === id,
    )
})

const openCount = computed(
    () =>
        trackers.value.filter((t) =>
            isApplicationOpen(t.statuses, userStore.autoCompleteStatuses, now.value),
        ).length,
)

const summary = computed(() => {
    const name = company.value?.name ?? ''
    if (trackers.value.length === 0) return t('company.deleteCompanyDialog.summary.none', { name })
    const open = openCount.value
    const closed = trackers.value.length - open
    const params = { name, open: formatNumber(open), closed: formatNumber(closed) }
    if (open === 0) return t('company.deleteCompanyDialog.summary.closedOnly', params)
    if (closed === 0) return t('company.deleteCompanyDialog.summary.openOnly', params, open)
    return t('company.deleteCompanyDialog.summary.openAndClosed', params, open)
})

const otherCompanies = computed(() =>
    companyStore.companies
        .filter((c) => c.id !== company.value?.id)
        .map((c) => ({ id: c.id, label: c.name })),
)
const companyById = (id: string) => companyStore.companies.find((c) => c.id === id)

const contactCount = computed(
    () => journalStore.contacts.filter((c) => c.company?.id === company.value?.id).length,
)

function open(target: Company) {
    company.value = target
    moving.value = false
    moveTo.value = null
    term.value = ''
    error.value = null
    dialog.value?.showModal()
}

function close() {
    if (!busy.value) dialog.value?.close()
}

async function remove() {
    const target = company.value
    if (!target || busy.value) return
    const destination = moving.value ? moveTo.value : null

    busy.value = true
    error.value = null
    let undo: UndoEntry | null = null
    try {
        await companyStore.deleteCompany(target.id, destination, (entry) => (undo = entry))
    } catch (err) {
        error.value = ipcErrorMessage(err)
        return
    } finally {
        busy.value = false
    }
    dialog.value?.close()
    emit('deleted', undo)
}

defineExpose({ open })
</script>
