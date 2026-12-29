<template>
    <!-- Native <dialog> like ExportEventsDialog: focus trap, inert backdrop and Escape come with showModal(). -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto w-[min(26rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        aria-labelledby="data-export-title"
    >
        <form class="flex flex-col gap-4 p-5" @submit.prevent="save">
            <h2 id="data-export-title" class="text-lg font-semibold">
                {{ $t('settings.dataExportDialog.title') }}
            </h2>

            <fieldset class="m-0 flex flex-col gap-2 border-0 p-0">
                <legend class="text-ink-soft mb-1 p-0 text-sm">
                    {{ $t('settings.dataExportDialog.include') }}
                </legend>
                <label
                    v-for="option in tableOptions"
                    :key="option.value"
                    class="flex cursor-pointer items-center gap-2 text-sm"
                >
                    <input
                        v-model="tables"
                        type="checkbox"
                        :value="option.value"
                        class="accent-brand-500 m-0"
                    />
                    {{ option.label }}
                </label>
            </fieldset>

            <SelectField
                v-if="tables.includes('applications') && jobSearches.jobSearches.length > 1"
                id="data-export-search"
                v-model="jobSearchId"
                :label="$t('settings.dataExportDialog.jobSearch')"
                :options="searchOptions"
            />

            <label class="flex cursor-pointer items-center gap-2 text-sm">
                <input v-model="longText" type="checkbox" class="accent-brand-500 m-0" />
                {{ $t('settings.dataExportDialog.longText') }}
            </label>

            <div class="flex flex-col items-start gap-1.5">
                <span id="data-export-format" class="text-ink-soft text-sm">
                    {{ $t('settings.dataExportDialog.format') }}
                </span>
                <SegmentedControl
                    v-model="format"
                    :options="formatOptions"
                    labelledby="data-export-format"
                    segment-class="px-4 py-1.5 text-sm"
                />
                <p class="text-ink-soft text-sm">
                    {{
                        format === 'xlsx'
                            ? $t('settings.dataExportDialog.excelHint')
                            : $t('settings.dataExportDialog.csvHint')
                    }}
                </p>
            </div>

            <p v-if="problem" class="text-danger text-sm" role="alert">{{ problem }}</p>

            <div class="flex justify-end gap-2">
                <AppButton variant="text" size="small" @click="close">
                    {{ $t('common.cancel') }}
                </AppButton>
                <AppButton
                    type="submit"
                    color="primary"
                    size="small"
                    :loading="exporting.busy.value"
                    :disabled="!tables.length"
                >
                    {{ $t('settings.dataExportDialog.export') }}
                </AppButton>
            </div>
        </form>
    </dialog>
</template>

<script setup lang="ts">
// Data Export's choices (sc-67); main reads the database and saves the files through its own dialog.
import { computed, ref, useTemplateRef } from 'vue'

import { useBusy } from '../../composables/busy'
import { t } from '../../i18n'
import {
    EXPORT_TABLES,
    type DataExportCounts,
    type ExportFormat,
    type ExportTable,
} from '../../shared/dataExport'
import { sortJobSearches } from '../../shared/jobSearch'
import { useJobSearchStore } from '../../store/jobSearches'
import AppButton from '../ui/AppButton.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import SelectField from '../ui/SelectField.vue'

const emit = defineEmits<{ exported: [counts: DataExportCounts] }>()

const jobSearches = useJobSearchStore()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const tables = ref<ExportTable[]>([...EXPORT_TABLES])
const format = ref<ExportFormat>('xlsx')
/** Empty for every search. */
const jobSearchId = ref('')
const longText = ref(true)
const exporting = useBusy()

const tableOptions = computed(() => [
    { value: 'applications', label: t('settings.dataExportDialog.applications') },
    { value: 'companies', label: t('settings.dataExportDialog.companies') },
    { value: 'contacts', label: t('settings.dataExportDialog.contacts') },
])

const formatOptions = computed(() => [
    { value: 'xlsx' as const, label: t('settings.dataExportDialog.excel') },
    { value: 'csv' as const, label: t('settings.dataExportDialog.csv') },
])

const searchOptions = computed(() => [
    { value: '', label: t('settings.dataExportDialog.allSearches') },
    ...sortJobSearches(jobSearches.jobSearches).map((s) => ({ value: s.id, label: s.name })),
])

const problem = computed(() =>
    tables.value.length ? exporting.error.value : t('settings.dataExportDialog.nothingChosen'),
)

/** Every open starts on everything, so a choice left from last time doesn't leave data out unnoticed. */
function open() {
    tables.value = [...EXPORT_TABLES]
    format.value = 'xlsx'
    jobSearchId.value = ''
    longText.value = true
    exporting.error.value = null
    dialog.value?.showModal()
}

function close() {
    dialog.value?.close()
}

async function save() {
    if (!tables.value.length || exporting.busy.value) return
    await exporting.run(async () => {
        const counts = await window.api.saveDataExport({
            tables: [...tables.value],
            format: format.value,
            jobSearchId: jobSearchId.value || null,
            longText: longText.value,
        })
        if (!counts) return
        close()
        emit('exported', counts)
    })
}

defineExpose({ open })
</script>
