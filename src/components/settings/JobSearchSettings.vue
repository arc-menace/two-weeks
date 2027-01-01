<template>
    <section ref="root" data-focus-list class="flex flex-col gap-3">
        <ul class="flex list-none flex-col gap-1 p-0">
            <li
                v-for="search in searches"
                :key="search.id"
                :data-focus-row="search.id"
                class="border-line rounded-lg border-[1px] border-solid px-3 py-2"
            >
                <SwapTransition>
                    <div
                        v-if="editingId === search.id && editDraft"
                        class="flex flex-wrap items-center gap-3"
                    >
                        <ChangedOutsideBar
                            v-if="changedOutside"
                            class="basis-full"
                            @reload="reload"
                        />
                        <JobSearchFields :id="search.id" v-model="editDraft" />
                        <div class="flex w-full items-center justify-end gap-2">
                            <AppButton variant="text" size="small" :disabled="busy" @click="cancel">
                                {{ $t('common.cancel') }}
                            </AppButton>
                            <AppButton
                                variant="flat"
                                color="primary"
                                size="small"
                                :loading="busy"
                                :disabled="!!draftError"
                                @click="saveEdit(search)"
                            >
                                {{ $t('common.save') }}
                            </AppButton>
                        </div>
                    </div>

                    <div v-else class="flex flex-wrap items-center gap-3">
                        <!-- brand-50 and surface nearly match the page, so a step darker. -->
                        <span
                            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                            :class="
                                search.endDate
                                    ? 'bg-line text-ink-soft'
                                    : 'bg-brand-100 text-brand-700'
                            "
                        >
                            <component
                                :is="iconFor(search.icon)"
                                class="h-4 w-4"
                                aria-hidden="true"
                            />
                        </span>
                        <div class="min-w-0 flex-1">
                            <p class="flex items-center gap-2 text-sm">
                                <span class="truncate">{{ search.name }}</span>
                                <span
                                    v-if="search.id === jobSearchStore.activeJobSearchId"
                                    class="bg-brand-50 text-brand-700 rounded-full px-2 py-0.5 text-xs font-medium"
                                >
                                    {{ $t('settings.jobSearchSettings.current') }}
                                </span>
                            </p>
                            <p class="text-ink-faint text-xs">
                                {{ formatJobSearchDates(search, now) }} ·
                                {{ countLabel(search.id) }}
                            </p>
                        </div>
                        <AppButton
                            v-if="search.id !== jobSearchStore.activeJobSearchId"
                            variant="tonal"
                            size="small"
                            :disabled="busy"
                            @click="select(search.id)"
                        >
                            {{ $t('settings.jobSearchSettings.select') }}
                        </AppButton>
                        <AppButton
                            variant="tonal"
                            size="small"
                            :disabled="busy"
                            @click="startEditing(search)"
                        >
                            {{ $t('common.edit') }}
                        </AppButton>
                        <ConfirmButton
                            :label="$t('common.delete')"
                            :prompt="deletePrompt(search)"
                            :busy="busy"
                            :disabled="busy || isLast"
                            :disabled-reason="isLast ? tm(LAST_JOB_SEARCH_ERROR) : undefined"
                            @confirm="remove(search)"
                        >
                            <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                        </ConfirmButton>
                    </div>
                </SwapTransition>
            </li>
        </ul>

        <!-- One swap for the form and the button it replaces, so the page below moves once. -->
        <SwapTransition>
            <div v-if="addDraft" class="flex flex-col gap-3">
                <div
                    class="border-line flex flex-wrap items-center gap-3 rounded-lg border-[1px] border-dashed px-3 py-2"
                >
                    <JobSearchFields id="new" v-model="addDraft" />
                    <div class="flex w-full items-center justify-end gap-2">
                        <AppButton variant="text" size="small" :disabled="busy" @click="cancel">
                            {{ $t('common.cancel') }}
                        </AppButton>
                        <AppButton
                            variant="flat"
                            color="primary"
                            size="small"
                            :loading="busy"
                            :disabled="!!draftError"
                            @click="add"
                        >
                            {{ $t('settings.jobSearchSettings.startSearch') }}
                        </AppButton>
                    </div>
                </div>
                <span v-if="error" class="text-danger text-sm" role="alert">{{ error }}</span>
                <span v-else-if="draftError" class="text-danger text-sm">{{ draftError }}</span>
            </div>

            <div v-else class="flex items-center gap-2">
                <AppButton data-focus-fallback variant="tonal" size="small" @click="startAdding">
                    <IconPlus class="me-1.5 h-3 w-3" aria-hidden="true" />
                    {{ $t('settings.jobSearchSettings.newSearch') }}
                </AppButton>
                <!-- Only the failed save is an alert; the draft's problem shows as it is typed. -->
                <span v-if="error" class="text-danger text-sm" role="alert">{{ error }}</span>
                <span v-else-if="draftError" class="text-danger text-sm">{{ draftError }}</span>
                <span v-else-if="deleted" class="text-ink-soft flex items-center gap-2 text-sm">
                    {{ $t('settings.jobSearchSettings.deleted', { name: deleted.name }) }}
                    <AppButton variant="tonal" size="small" :disabled="busy" @click="undoDelete">
                        {{ $t('settings.jobSearchSettings.undo') }}
                    </AppButton>
                </span>
            </div>
        </SwapTransition>
    </section>
</template>

<script setup lang="ts">
// Rows follow StatusOptionsSettings: an edit swaps the row for its fields and
// wraps onto a second line when the column is too narrow. A new search becomes
// the current one, since that is where the user's next applications go. The
// last search can't be deleted, so there is always one to add to; the handler
// refuses it too, and the button says why it is off.
import { computed, ref, useTemplateRef } from 'vue'

import JobSearchFields from './JobSearchFields.vue'
import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import SwapTransition from '../ui/SwapTransition.vue'
import IconPlus from '../../assets/icons/plus.svg?component'
import IconTrash from '../../assets/icons/trash.svg?component'
import { removeRowById } from '../../composables/deleteFocus'
import { formatJobSearchDates } from '../../composables/eventDate'
import { iconComponent } from '../../composables/icons'
import { useListEditor } from '../../composables/listEditor'
import {
    type JobSearchDraft,
    jobSearchDraftError,
    jobSearchDraftFrom,
    jobSearchFromDraft,
    newJobSearchDraft,
} from '../../drafts/jobSearchDraft'
import type { JobSearch } from '../../models'
import {
    DEFAULT_JOB_SEARCH_ICON,
    LAST_JOB_SEARCH_ERROR,
    sortJobSearches,
} from '../../shared/jobSearch'
import { useJobSearchStore } from '../../store/jobSearches'
import { useApplicationStore } from '../../store/applications'
import AppButton from '../ui/AppButton.vue'
import { formatNumber, t, tm } from '../../i18n'

const jobSearchStore = useJobSearchStore()
const applicationStore = useApplicationStore()
const now = new Date()

const searches = computed(() => sortJobSearches(jobSearchStore.jobSearches))
const isLast = computed(() => searches.value.length === 1)

const deleted = ref<JobSearch | null>(null)
// Any other write replaces the "Deleted" notice and its Undo.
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
} = useListEditor<JobSearchDraft>({
    onStart: () => (deleted.value = null),
    editDraftOf: (id) => {
        const search = jobSearchStore.jobSearches.find((s) => s.id === id)
        return search ? jobSearchDraftFrom(search) : null
    },
})

const draftError = computed(() => {
    const open = addDraft.value ?? editDraft.value
    return open ? jobSearchDraftError(open) : null
})

function iconFor(icon: string | null) {
    return iconComponent(icon) ?? iconComponent(DEFAULT_JOB_SEARCH_ICON)
}

const countOf = (id: string) => applicationStore.applicationCountByJobSearch[id] ?? 0

function countLabel(id: string) {
    const count = countOf(id)
    return t('settings.jobSearchSettings.count', { count: formatNumber(count) }, count)
}

function deletePrompt(search: JobSearch) {
    const count = countOf(search.id)
    return t(
        'settings.jobSearchSettings.deletePrompt',
        { name: search.name, count: formatNumber(count) },
        count,
    )
}

function startEditing(search: JobSearch) {
    openEdit(search.id, jobSearchDraftFrom(search))
}

function startAdding() {
    openAdd(newJobSearchDraft())
}

async function select(id: string) {
    await run(() => jobSearchStore.setActiveJobSearch(id))
}

async function saveEdit(search: JobSearch) {
    if (draftError.value) return
    await submitEdit((draft) =>
        jobSearchStore.updateJobSearch({ ...search, ...jobSearchFromDraft(draft) }),
    )
}

async function add() {
    if (draftError.value) return
    await submitAdd(async (draft) => {
        const id = await jobSearchStore.createJobSearch(jobSearchFromDraft(draft))
        await jobSearchStore.setActiveJobSearch(id)
    })
}

askBeforeLeaving(
    async () => {
        if (adding.value) return add()
        const search = searches.value.find((s) => s.id === editingId.value)
        if (search) await saveEdit(search)
    },
    () => draftError.value,
)

const root = useTemplateRef<HTMLElement>('root')

async function remove(search: JobSearch) {
    if (editingId.value === search.id) cancel()
    await removeRowById(root.value, search.id, () =>
        run(async () => {
            if (await jobSearchStore.deleteJobSearch(search.id)) deleted.value = search
        }),
    )
}

async function undoDelete() {
    const search = deleted.value
    if (search) await run(() => jobSearchStore.restoreJobSearch(search.id))
}
</script>
