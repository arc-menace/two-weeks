<template>
    <!-- Same shell as NewApplicationModal: a fixed height, so the review table
         scrolls between the title and the buttons. -->
    <dialog
        ref="dialog"
        :aria-labelledby="titleId"
        class="bg-raised text-ink m-auto w-[min(64rem,94vw)] overflow-hidden border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        @close="onClose"
    >
        <div class="flex h-[min(48rem,90vh)] flex-col">
            <div class="flex items-baseline gap-4 px-5 pt-5 pb-3">
                <h2 :id="titleId" class="text-lg font-semibold">
                    {{ $t('application.importApplicationsModal.title') }}
                </h2>
                <ol
                    v-if="step !== 'summary'"
                    class="text-ink-faint m-0 ms-auto flex list-none gap-3 p-0 text-sm"
                    :aria-label="$t('application.importApplicationsModal.steps')"
                >
                    <li
                        v-for="s in steps"
                        :key="s.key"
                        :class="s.key === step ? 'text-ink font-semibold' : ''"
                        :aria-current="s.key === step ? 'step' : undefined"
                    >
                        {{ s.label }}
                    </li>
                </ol>
            </div>

            <div class="me-page-gap min-h-0 flex-1 overflow-y-auto ps-5 pe-3 pt-1 pb-4">
                <!-- File -->
                <div v-if="step === 'file'" class="flex flex-col gap-4">
                    <p class="text-ink-soft m-0 text-sm">
                        {{ $t('application.importApplicationsModal.fileIntro') }}
                    </p>
                    <div
                        data-testid="import-drop-zone"
                        class="flex items-center gap-3 border p-4 [border-style:dashed]"
                        :class="dragging ? 'border-brand-500 bg-brand-500/10' : 'border-line'"
                        style="border-radius: var(--radius-card)"
                        @dragenter.prevent="dragEnter"
                        @dragover.prevent="dragOver"
                        @dragleave="dragLeave"
                        @drop.prevent="dropFile"
                    >
                        <AppButton
                            variant="tonal"
                            size="small"
                            :loading="busy"
                            @click="wizard.chooseFile"
                        >
                            {{
                                file
                                    ? $t('application.importApplicationsModal.chooseAnother')
                                    : $t('application.importApplicationsModal.chooseFile')
                            }}
                        </AppButton>
                        <span v-if="file" class="text-sm">
                            {{ file.fileName }}
                            <span class="text-ink-soft">· {{ rowCountText }}</span>
                        </span>
                        <span v-else class="text-ink-soft text-sm">{{
                            $t('application.importApplicationsModal.orDrop')
                        }}</span>
                    </div>
                    <SelectField
                        v-if="file && file.sheets.length > 1"
                        id="import-sheet"
                        :model-value="state.sheetName"
                        :label="$t('application.importApplicationsModal.sheet')"
                        class="max-w-xs"
                        :options="file.sheets.map((s) => ({ value: s.name, label: s.name }))"
                        @update:model-value="
                            (name: string) => dispatch({ type: 'sheetChosen', name })
                        "
                    />
                    <div v-if="sheet?.topRows.length" class="flex flex-wrap items-start gap-4">
                        <SelectField
                            id="import-header-row"
                            :model-value="String(headerRow)"
                            :label="$t('application.importApplicationsModal.headerRow')"
                            class="w-96 max-w-full"
                            :options="headerRowOptions"
                            @update:model-value="
                                (row: string) =>
                                    dispatch({ type: 'headerRowChosen', row: Number(row) })
                            "
                        />
                        <TextField
                            id="import-first-data-row"
                            v-model="firstDataRowText"
                            type="number"
                            :label="$t('application.importApplicationsModal.firstDataRow')"
                            :min="headerRow + 1"
                            class="w-40"
                        />
                    </div>
                    <SelectField
                        v-if="searchOptions.length"
                        id="import-job-search"
                        v-model="jobSearchId"
                        :label="$t('application.importApplicationsModal.importInto')"
                        class="max-w-xs"
                        :options="searchOptions"
                    />
                </div>

                <!-- Columns -->
                <div v-else-if="step === 'columns' && sheet" class="flex flex-col gap-5">
                    <div
                        v-if="aiEnabled"
                        class="border-line flex flex-col gap-2 border p-3 [border-style:solid]"
                        style="border-radius: var(--radius-card)"
                    >
                        <p class="text-ink-soft m-0 text-sm">
                            {{
                                $t('application.importApplicationsModal.aiNotice', {
                                    count: IMPORT_SAMPLE_ROWS,
                                })
                            }}
                        </p>
                        <div class="flex items-center gap-2">
                            <AppButton
                                variant="tonal"
                                size="small"
                                color="ai"
                                :loading="suggesting"
                                :disabled="busy"
                                @click="wizard.suggestMapping"
                            >
                                {{ $t('application.importApplicationsModal.suggestMapping') }}
                            </AppButton>
                            <AppButton
                                variant="tonal"
                                size="small"
                                color="ai"
                                :disabled="busy || suggesting"
                                @click="wizard.startRewrite"
                            >
                                {{ $t('application.importApplicationsModal.rewriteWithAi') }}
                            </AppButton>
                            <span v-if="state.suggested" class="text-ai-text text-sm">
                                {{ $t('application.importApplicationsModal.suggested') }}
                            </span>
                        </div>
                    </div>

                    <table class="w-full border-collapse text-sm">
                        <thead>
                            <tr class="text-ink-soft text-start">
                                <th class="pb-2 font-medium">
                                    {{ $t('application.importApplicationsModal.column') }}
                                </th>
                                <th class="pb-2 font-medium">
                                    {{ $t('application.importApplicationsModal.sample') }}
                                </th>
                                <th class="w-56 pb-2 font-medium">
                                    {{ $t('application.importApplicationsModal.field') }}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr
                                v-for="(header, column) in headers"
                                :key="column"
                                class="border-line border-t [border-top-style:solid]"
                            >
                                <td class="py-1.5 pe-3 font-medium">{{ header }}</td>
                                <td class="text-ink-soft max-w-0 truncate py-1.5 pe-3">
                                    {{ sampleOf(column) }}
                                </td>
                                <td class="py-1.5">
                                    <SelectField
                                        :id="`import-column-${column}`"
                                        :model-value="fieldOfColumn(mapping, column)"
                                        :aria-label="
                                            $t('application.importApplicationsModal.fieldFor', {
                                                header,
                                            })
                                        "
                                        :options="fieldOptions"
                                        dense
                                        @update:model-value="
                                            (field: string) => setField(column, field)
                                        "
                                    />
                                </td>
                            </tr>
                        </tbody>
                    </table>

                    <label v-if="mapping.url !== undefined" class="flex items-center gap-2 text-sm">
                        <input v-model="readListings" type="checkbox" class="accent-brand-500" />
                        {{ $t('application.importApplicationsModal.readListings') }}
                    </label>

                    <div v-if="mapping.jobTitle !== undefined">
                        <h3 class="mb-2 text-sm font-semibold">
                            {{ $t('application.importApplicationsModal.preview') }}
                        </h3>
                        <ImportRowsTable :rows="(preview?.rows ?? []).slice(0, 3)" />
                    </div>
                </div>

                <!-- AI rewrite -->
                <div v-else-if="step === 'rewrite'" class="flex flex-col gap-3">
                    <template v-if="rewrite?.status === 'running'">
                        <p class="m-0 text-sm">
                            {{
                                $t('application.importApplicationsModal.rewriting', {
                                    done: formatNumber(rewrite.progress.done),
                                    total: formatNumber(rewrite.progress.total),
                                })
                            }}
                        </p>
                        <ProgressBar
                            color="ai"
                            :aria-label="$t('application.importApplicationsModal.rewritingLabel')"
                            :value="rewrite.progress.done"
                            :max="rewrite.progress.total || 1"
                            :indeterminate="!rewrite.progress.done"
                        />
                        <div>
                            <AppButton variant="tonal" size="small" @click="wizard.stopRewrite">{{
                                $t('application.importApplicationsModal.stop')
                            }}</AppButton>
                        </div>
                    </template>
                    <template v-else-if="rewriteResult">
                        <p class="m-0 text-sm">{{ rewriteSummary }}</p>
                        <p v-if="rewriteResult.failed" class="text-ink-soft m-0 text-sm">
                            {{
                                $t(
                                    'application.importApplicationsModal.rewriteFailed',
                                    { count: formatNumber(rewriteResult.failed) },
                                    rewriteResult.failed,
                                )
                            }}
                        </p>
                    </template>
                </div>

                <!-- Listing reads -->
                <div v-else-if="step === 'listings'" class="flex flex-col gap-3">
                    <template v-if="listings?.status === 'running'">
                        <p class="m-0 text-sm">
                            {{
                                $t('application.importApplicationsModal.readingListings', {
                                    done: formatNumber(listings.progress.done),
                                    total: formatNumber(listings.progress.total),
                                })
                            }}
                        </p>
                        <ProgressBar
                            :aria-label="
                                $t('application.importApplicationsModal.readingListingsLabel')
                            "
                            :value="listings.progress.done"
                            :max="listings.progress.total || 1"
                            :indeterminate="!listings.progress.total"
                        />
                        <div>
                            <AppButton variant="tonal" size="small" @click="wizard.stopListings">{{
                                $t('application.importApplicationsModal.stop')
                            }}</AppButton>
                        </div>
                    </template>
                    <template v-else-if="listingsResult">
                        <p class="m-0 text-sm">{{ listingsSummary }}</p>
                        <p v-if="listingsResult.failed" class="text-ink-soft m-0 text-sm">
                            {{
                                $t(
                                    'application.importApplicationsModal.listingsFailed',
                                    { count: formatNumber(listingsResult.failed) },
                                    listingsResult.failed,
                                )
                            }}
                        </p>
                    </template>
                </div>

                <!-- Statuses -->
                <div v-else-if="step === 'statuses' && preview" class="flex flex-col gap-3">
                    <p class="text-ink-soft m-0 text-sm">
                        {{ $t('application.importApplicationsModal.statusesIntro') }}
                    </p>
                    <table class="w-full border-collapse text-sm">
                        <tbody>
                            <tr
                                v-for="value in preview.statusValues"
                                :key="value.key"
                                class="border-line border-t [border-top-style:solid] first:border-t-0"
                            >
                                <td class="py-1.5 pe-3 font-medium">{{ value.value }}</td>
                                <td class="text-ink-soft py-1.5 pe-3">
                                    {{
                                        $t(
                                            'application.importApplicationsModal.rows',
                                            { count: formatNumber(value.count) },
                                            value.count,
                                        )
                                    }}
                                </td>
                                <td class="w-56 py-1.5">
                                    <SelectField
                                        :id="`import-status-${value.key}`"
                                        :model-value="
                                            statusChoiceValue(state.statuses[value.key], value)
                                        "
                                        :aria-label="
                                            $t('application.importApplicationsModal.statusFor', {
                                                value: value.value,
                                            })
                                        "
                                        :options="statusOptions"
                                        dense
                                        @update:model-value="
                                            (choice: string) =>
                                                dispatch({
                                                    type: 'statusSet',
                                                    key: value.key,
                                                    choice: statusChoiceOf(choice),
                                                })
                                        "
                                    />
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <!-- Review -->
                <div v-else-if="step === 'review' && preview" class="flex flex-col gap-3">
                    <div class="flex items-center gap-2">
                        <button
                            v-for="f in filters"
                            :key="f.key"
                            type="button"
                            class="h-[26px] rounded-full border-[1px] border-solid px-2.5 text-xs transition-colors"
                            :class="
                                filter === f.key
                                    ? 'border-primary bg-primary text-white'
                                    : 'border-ink-faint text-ink hover:bg-surface bg-transparent'
                            "
                            :aria-pressed="filter === f.key"
                            @click="dispatch({ type: 'filterSet', filter: f.key })"
                        >
                            {{ f.label }}
                        </button>
                    </div>
                    <ImportRowsTable v-model:included="included" :rows="filteredRows" selectable />
                    <p v-if="!filteredRows.length" class="text-ink-soft text-center text-sm">
                        {{ $t('application.importApplicationsModal.noRows') }}
                    </p>
                </div>

                <!-- Summary -->
                <div v-else-if="step === 'summary' && result" class="flex flex-col gap-3">
                    <p class="m-0 text-sm">
                        {{
                            $t('application.importApplicationsModal.summary', {
                                created: formatNumber(result.created),
                                skipped: formatNumber(result.skipped),
                                failed: formatNumber(result.failed.length),
                            })
                        }}
                    </p>
                    <ul v-if="result.failed.length" class="text-danger m-0 ps-5 text-sm">
                        <li v-for="f in result.failed" :key="f.row">
                            {{
                                $t('application.importApplicationsModal.failedRow', {
                                    row: f.row,
                                    messages: f.messages.map(tm).join('; '),
                                })
                            }}
                        </li>
                    </ul>
                </div>
            </div>

            <div
                class="border-line flex items-center gap-2 border-t [border-top-style:solid] px-5 py-3"
            >
                <p v-if="error" role="alert" class="text-danger m-0 text-sm">{{ error }}</p>
                <p v-else-if="hint ?? reviewCounts" class="text-ink-soft m-0 text-sm">
                    {{ hint ?? reviewCounts }}
                </p>
                <template v-if="step === 'summary'">
                    <AppButton
                        variant="flat"
                        color="primary"
                        size="small"
                        class="ms-auto"
                        @click="close"
                    >
                        {{ $t('common.done') }}
                    </AppButton>
                </template>
                <template v-else>
                    <AppButton variant="text" size="small" class="ms-auto" @click="close">
                        {{ $t('common.cancel') }}
                    </AppButton>
                    <AppButton
                        v-if="step !== 'file'"
                        variant="text"
                        size="small"
                        :disabled="busy"
                        @click="wizard.back"
                    >
                        {{ $t('common.back') }}
                    </AppButton>
                    <AppButton
                        variant="flat"
                        color="primary"
                        size="small"
                        :loading="busy"
                        :disabled="!!hint"
                        @click="wizard.next"
                    >
                        {{ step === 'review' ? importLabel : $t('common.next') }}
                    </AppButton>
                </template>
            </div>
        </div>
    </dialog>
</template>

<script setup lang="ts">
// Spreadsheet import (sc-68). Main holds the file and does every reading; this
// only renders the wizard's state (useImportWizard, sc-359) and sends the user's
// choices as actions. With AI on (sc-164), main can also suggest the mapping or
// rewrite the rows, which then go through the same statuses and review.
import { computed, onMounted, ref, useId, useTemplateRef, watch } from 'vue'

import ImportRowsTable from './ImportRowsTable.vue'
import SelectField from '../ui/SelectField.vue'
import TextField from '../ui/TextField.vue'
import { fieldOfColumn, statusChoiceOf, statusChoiceValue } from '../../drafts/importDraft'
import {
    IMPORT_FIELDS,
    IMPORT_SAMPLE_ROWS,
    type ImportFieldKey,
} from '../../shared/applicationImport'
import { sortJobSearches } from '../../shared/jobSearch'
import { formatNumber, t, tm } from '../../i18n'
import { afterFade } from '../../composables/afterFade'
import { useImportWizard } from '../../composables/importWizard'
import {
    firstDataRowOf,
    headersOf,
    hintOf,
    rowCountOf,
    sheetOf,
    stepsOf,
} from '../../composables/importWizardState'
import { useJobSearchStore } from '../../store/jobSearches'
import { useSettingsStore } from '../../store/settings'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import AppButton from '../ui/AppButton.vue'
import ProgressBar from '../ui/ProgressBar.vue'

// Names the dialog by its heading; useId since a page can mount more than one.
const titleId = useId()

const open = defineModel<boolean>({ required: true })

const jobSearchStore = useJobSearchStore()
const settingsStore = useSettingsStore()
const deviceStore = useDeviceSettingsStore()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const wizard = useImportWizard()
const { busy, dispatch } = wizard
const state = wizard.state

const step = computed(() => state.value.step)
const file = computed(() => state.value.file)
const mapping = computed(() => state.value.mapping)
const preview = computed(() => state.value.preview)
const result = computed(() => state.value.result)
const error = computed(() => state.value.error)
const filter = computed(() => state.value.filter)
const headerRow = computed(() => state.value.headerRow)
const sheet = computed(() => sheetOf(state.value))
const headers = computed(() => headersOf(state.value))
const steps = computed(() => stepsOf(state.value))
const hint = computed(() => hintOf(state.value))
const suggesting = computed(() => state.value.pendingSuggestion !== null)
const rewrite = computed(() => state.value.rewrite)
const rewriteResult = computed(() =>
    rewrite.value?.status === 'done' ? rewrite.value.result : null,
)
const listings = computed(() => state.value.listings)
const listingsResult = computed(() =>
    listings.value?.status === 'done' ? listings.value.result : null,
)

const aiEnabled = computed(() => deviceStore.aiEnabled)

const jobSearchId = computed({
    get: () => state.value.jobSearchId,
    set: (id: string) => dispatch({ type: 'jobSearchChosen', id }),
})
const firstDataRowText = computed({
    get: () => state.value.firstDataRowText,
    set: (text: string | number | null) => dispatch({ type: 'firstDataRowSet', text }),
})
const readListings = computed({
    get: () => state.value.readListings,
    set: (value: boolean) => dispatch({ type: 'readListingsSet', value }),
})
const included = computed({
    get: () => state.value.included as Set<number>,
    set: (rows: Set<number>) => dispatch({ type: 'includedSet', included: rows }),
})

const searchOptions = computed(() =>
    sortJobSearches(jobSearchStore.jobSearches).map((s) => ({ value: s.id, label: s.name })),
)

const fieldOptions = computed(() => [
    { value: '', label: t('application.importApplicationsModal.dontImport') },
    ...IMPORT_FIELDS.map((f) => ({
        value: f.key,
        label:
            f.key === 'jobTitle'
                ? t('application.importApplicationsModal.requiredField', { field: f.label })
                : f.label,
    })),
])

const statusOptions = computed(() => [
    { value: 'create', label: t('application.importApplicationsModal.createOption') },
    ...settingsStore.applicationStatusOptions.map((o) => ({
        value: `option:${o.id}`,
        label: o.status,
    })),
    { value: 'ignore', label: t('application.importApplicationsModal.ignore') },
])

const headerRowOptions = computed(() =>
    (sheet.value?.topRows ?? []).map(({ row, cells }) => {
        const text = cells.filter(Boolean).join(', ')
        return {
            value: String(row),
            label: t('application.importApplicationsModal.headerRowOption', {
                row,
                text: text.length > 60 ? `${text.slice(0, 60)}…` : text,
            }),
        }
    }),
)

const rowCountText = computed(() => {
    const count = rowCountOf(state.value)
    return t('application.importApplicationsModal.rows', { count: formatNumber(count) }, count)
})

const filters = computed(() => {
    const rows = preview.value?.rows ?? []
    return [
        {
            key: 'all' as const,
            label: t('application.importApplicationsModal.filters.all', {
                count: formatNumber(rows.length),
            }),
        },
        {
            key: 'errors' as const,
            label: t('application.importApplicationsModal.filters.errors', {
                count: formatNumber(rows.filter((r) => r.errors.length).length),
            }),
        },
        {
            key: 'duplicates' as const,
            label: t('application.importApplicationsModal.filters.duplicates', {
                count: formatNumber(rows.filter((r) => r.duplicate).length),
            }),
        },
    ]
})

const filteredRows = computed(() => {
    const rows = preview.value?.rows ?? []
    if (filter.value === 'errors') return rows.filter((r) => r.errors.length)
    if (filter.value === 'duplicates') return rows.filter((r) => r.duplicate)
    return rows
})

const importCount = computed(() => state.value.included.size)
const importLabel = computed(() =>
    t(
        'application.importApplicationsModal.importButton',
        { count: formatNumber(importCount.value) },
        importCount.value,
    ),
)

const reviewCounts = computed(() => {
    if (step.value !== 'review' || !preview.value) return null
    const { rows } = preview.value
    const errors = rows.filter((r) => r.errors.length).length
    const skipped = rows.length - importCount.value - errors
    return t('application.importApplicationsModal.reviewCounts', {
        count: formatNumber(importCount.value),
        skipped: formatNumber(skipped),
        errors: formatNumber(errors),
    })
})

const rewriteSummary = computed(() => {
    const r = rewriteResult.value
    if (!r) return ''
    const counts = { done: formatNumber(r.rows), total: formatNumber(r.total) }
    return r.stopped || r.error
        ? t('application.importApplicationsModal.rewriteStopped', counts)
        : t('application.importApplicationsModal.rewriteDone', counts)
})

const listingsSummary = computed(() => {
    const r = listingsResult.value
    if (!r) return ''
    if (!r.total) return t('application.importApplicationsModal.noListings')
    const counts = { done: formatNumber(r.read + r.failed), total: formatNumber(r.total) }
    return r.stopped
        ? t('application.importApplicationsModal.listingsStopped', counts)
        : t('application.importApplicationsModal.listingsDone', counts)
})

function sampleOf(column: number) {
    const first = firstDataRowOf(state.value)
    return (sheet.value?.topRows ?? [])
        .filter((r) => r.row >= first)
        .slice(0, 3)
        .map((r) => r.cells[column])
        .filter(Boolean)
        .join(', ')
}

function setField(column: number, field: string) {
    dispatch({ type: 'fieldSet', column, field: field as ImportFieldKey | '' })
}

const dragging = ref(false)
// Counted because dragleave fires when the pointer crosses into a child.
let dragDepth = 0

const draggingFiles = (event: DragEvent) => !!event.dataTransfer?.types.includes('Files')

function dragEnter(event: DragEvent) {
    if (!draggingFiles(event)) return
    dragDepth++
    dragging.value = true
}

function dragOver(event: DragEvent) {
    if (event.dataTransfer) event.dataTransfer.dropEffect = draggingFiles(event) ? 'copy' : 'none'
}

function dragLeave() {
    dragDepth = Math.max(0, dragDepth - 1)
    if (!dragDepth) dragging.value = false
}

function dropFile(event: DragEvent) {
    dragDepth = 0
    dragging.value = false
    return wizard.dropFile(event.dataTransfer?.files)
}

function close() {
    dialog.value?.close()
}

function onClose() {
    open.value = false
    // The file goes then too: dropping it fails a run in progress, which would show.
    afterFade(dialog.value, wizard.close)
}

function show() {
    // Opened again before it had faded, it still holds the last file.
    wizard.close()
    wizard.reset(jobSearchStore.activeJobSearchId ?? searchOptions.value[0]?.value ?? '')
    dragging.value = false
    dragDepth = 0
    dialog.value?.showModal()
}

watch(open, (isOpen) => {
    if (isOpen) show()
    else if (dialog.value?.open) dialog.value.close()
})
// The applications page mounts this when it is first opened, which the watch doesn't see.
onMounted(() => {
    if (open.value) show()
})
</script>
