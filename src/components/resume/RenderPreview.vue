<template>
    <PdfPreview :data="data" :view-key="doc.path" :empty-text="emptyText">
        <template #status>
            <span v-if="doc.rendering" class="text-ink-soft">{{
                $t('resume.renderPreview.rendering')
            }}</span>
            <span v-else-if="failed" class="text-danger font-medium">{{
                $t('resume.renderPreview.failed')
            }}</span>
            <span
                v-if="doc.outOfDate && !doc.rendering"
                class="border-line text-ink-soft rounded-full border-[1px] border-solid px-2 py-0.5"
                :title="$t('resume.renderPreview.outOfDateTitle')"
            >
                {{ $t('resume.renderPreview.outOfDate') }}
            </span>
        </template>
        <template v-if="doc.render?.ok && !doc.rendering && !failed" #corner>
            <template v-if="doc.render.cached">{{ $t('resume.renderPreview.unchanged') }}</template>
            <template v-else>{{
                $t('resume.renderPreview.renderedIn', {
                    duration: formatDuration(doc.render.durationMs),
                })
            }}</template>
        </template>
        <template #actions>
            <button
                v-if="checks?.length"
                type="button"
                class="border-line flex h-6 flex-none cursor-pointer items-center gap-1.5 rounded-md border-[1px] border-solid px-2 text-xs tabular-nums transition-colors"
                :class="[
                    layout.showChecks ? 'bg-paper' : 'hover:bg-paper bg-transparent',
                    issues ? 'text-warning' : 'text-ink-soft',
                ]"
                :aria-expanded="layout.showChecks"
                :aria-label="$t('resume.renderPreview.checksLabel', checkCounts)"
                :title="
                    $t(
                        layout.showChecks
                            ? 'resume.renderPreview.hideChecks'
                            : 'resume.renderPreview.showChecks',
                    )
                "
                @click="layout.showChecks = !layout.showChecks"
            >
                <IconWarning v-if="issues" class="h-3 w-3" aria-hidden="true" />
                <IconCheck v-else class="h-3 w-3" aria-hidden="true" />
                <span>{{ $t('resume.renderPreview.checksCount', checkCounts) }}</span>
                <IconChevronDown
                    class="h-2.5 w-2.5 transition-transform"
                    :class="{ 'rotate-180': layout.showChecks }"
                    aria-hidden="true"
                />
            </button>
            <div class="flex items-center gap-0.5">
                <slot name="export" />
                <button
                    type="button"
                    :class="TOOL_BUTTON"
                    :title="$t('resume.renderPreview.rerender')"
                    :aria-label="$t('resume.renderPreview.rerender')"
                    :disabled="doc.rendering"
                    @click="emit('rerender')"
                >
                    <IconRerender class="h-3 w-3" aria-hidden="true" />
                </button>
                <button
                    type="button"
                    :popovertarget="optionsId"
                    :style="{ anchorName: `--${optionsId}` }"
                    :class="TOOL_BUTTON"
                    :title="$t('resume.renderPreview.options')"
                    :aria-label="$t('resume.renderPreview.options')"
                >
                    <IconEllipsis class="h-3 w-3" aria-hidden="true" />
                </button>
            </div>
            <slot name="save" />
            <AnchoredPopover :id="optionsId" :anchor="`--${optionsId}`" align="right">
                <ToggleSwitch
                    v-model="layout.autoRender"
                    :label="$t('resume.renderPreview.autoRender')"
                    label-side="end"
                />
            </AnchoredPopover>
        </template>
        <template #side>
            <ValidationPanel v-if="layout.showChecks && checks?.length" :results="checks" />
        </template>
        <template #message>
            <p v-if="saveError" role="alert" class="text-danger m-0 px-3 py-2 text-sm">
                {{ saveError }}
            </p>
            <div
                v-if="failed"
                role="alert"
                class="border-line flex items-start gap-3 border-0 border-b-[1px] border-solid px-3 py-2 text-sm"
            >
                <p
                    class="text-danger m-0 max-h-32 min-w-0 flex-1 overflow-auto break-words whitespace-pre-wrap"
                >
                    {{ failed.message }}
                </p>
                <AppButton
                    v-if="failed.line"
                    variant="tonal"
                    size="small"
                    class="flex-none"
                    @click="emit('goToLine', failed.line)"
                >
                    {{ $t('resume.renderPreview.goToLine', { line: failed.line }) }}
                </AppButton>
                <AppButton
                    v-else-if="failed.styleLine"
                    variant="tonal"
                    size="small"
                    class="flex-none"
                    @click="emit('goToStyleLine', failed.styleLine)"
                >
                    {{ $t('resume.renderPreview.goToLine', { line: failed.styleLine }) }}
                </AppButton>
            </div>
            <div
                v-for="notice in notices"
                :key="notice.message"
                role="status"
                class="border-line flex items-start gap-3 border-0 border-b-[1px] border-solid px-3 py-2 text-sm"
            >
                <p class="text-ink-soft m-0 min-w-0 flex-1 break-words">{{ notice.message }}</p>
                <AppButton
                    v-if="notice.line"
                    variant="tonal"
                    size="small"
                    class="flex-none"
                    @click="emit('goToLine', notice.line)"
                >
                    {{ $t('resume.renderPreview.goToLine', { line: notice.line }) }}
                </AppButton>
            </div>
            <p v-if="loadError" role="alert" class="text-danger m-0 px-3 py-2 text-sm">
                {{ $t('resume.renderPreview.loadFailed', { error: loadError }) }}
            </p>
        </template>
    </PdfPreview>
</template>

<script setup lang="ts">
// The preview for an open markdown document: its latest render, or the last good
// PDF under the error when a render fails.
import { computed, ref, shallowRef, useId, watch } from 'vue'
import IconChevronDown from '../../assets/icons/chevron-down.svg?component'
import IconCheck from '../../assets/icons/circle-check.svg?component'
import IconWarning from '../../assets/icons/triangle-exclamation.svg?component'
import IconRerender from '../../assets/icons/arrows-rotate.svg?component'
import IconEllipsis from '../../assets/icons/ellipsis.svg?component'
import type { OpenDocument, PreviewApi } from '../../composables/openDocuments'
import { ipcErrorMessage } from '../../composables/ipcError'
import { formatNumber, t } from '../../i18n'
import { useResumeLayout } from '../../composables/resumeLayout'
import { readPdfForChecks, type ReadPdf } from '../../composables/resumeChecks'
import { parseFrontMatter } from '../../shared/documents'
import {
    DEFAULT_VALIDATION_SETTINGS,
    documentValidationSettings,
    validateDocument,
    validationIssues,
    missingFontsIn,
    type MissingFont,
    type ResumeValidationSettings,
} from '../../shared/resumeValidation'
import AnchoredPopover from '../ui/AnchoredPopover.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import PdfPreview from './PdfPreview.vue'
import ValidationPanel from './ValidationPanel.vue'
import AppButton from '../ui/AppButton.vue'
import { TOOL_BUTTON } from './toolButton'

const props = defineProps<{
    doc: OpenDocument
    api: PreviewApi
    /** Why the last save of the document or its style failed. */
    saveError?: string
    /** Which resume checks run (sc-368); the defaults when unset. */
    validation?: ResumeValidationSettings
    /** The linked application's listing skills; null when nothing links the document. */
    keywords?: string[] | null
    /** Reads the PDF for the checks; tests pass their own. */
    reader?: ReadPdf
}>()
const emit = defineEmits<{
    rerender: []
    goToLine: [line: number]
    /** A line in the document's look file (sc-318). */
    goToStyleLine: [line: number]
}>()

const layout = useResumeLayout()
const optionsId = `render-options-${useId()}`

const failed = computed(() => (props.doc.render?.ok === false ? props.doc.render : null))
// Hidden under a failure, where the error is what to fix first.
const notices = computed(() => (props.doc.render?.ok ? (props.doc.render.notices ?? []) : []))
const shown = computed(() => {
    const render = props.doc.render
    return render ? (render.ok ? render : render.lastGood) : null
})

const data = ref<Uint8Array | null>(null)
const loadError = ref<string | null>(null)
let loads = 0
let loadedPath: string | null = null

watch(
    () => [props.doc.path, shown.value?.pdfPath, shown.value?.renderedAt.getTime()] as const,
    async ([path]) => {
        const load = ++loads
        // Another document's pages must not show under this one's scroll position.
        if (path !== loadedPath) data.value = null
        loadedPath = path
        const pdf = shown.value
        if (!pdf) return void (data.value = null)
        try {
            const bytes = await props.api.readRenderedPdf(pdf.pdfPath)
            if (load !== loads) return
            data.value = bytes
            loadError.value = null
        } catch (err) {
            if (load === loads) loadError.value = ipcErrorMessage(err)
        }
    },
    { immediate: true },
)

// The checks run on each PDF the preview loads, against the markdown as it was then.
type Read = {
    pdf: Awaited<ReturnType<ReadPdf>> | null
    markdown: string
    bytes: number
    missingFonts: MissingFont[] | null
}
const read = shallowRef<Read | null>(null)
let reads = 0

// The document's own `max-pages`, as of the PDF shown, overrides the user's limit (sc-294).
const settings = computed(() =>
    documentValidationSettings(
        props.validation ?? DEFAULT_VALIDATION_SETTINGS,
        read.value?.markdown ?? props.doc.model.getValue(),
    ),
)

watch(data, async (bytes) => {
    const id = ++reads
    if (!bytes) return void (read.value = null)
    const markdown = props.doc.model.getValue()
    // The render that made this PDF already read typst's font warnings (sc-426), rather than parse them again.
    const missingFonts = missingFontsIn(shown.value?.notices)
    let pdf: Read['pdf'] = null
    try {
        pdf = await (props.reader ?? readPdfForChecks)(bytes)
    } catch {
        // The readable text check reports it.
    }
    if (id === reads) read.value = { pdf, markdown, bytes: bytes.byteLength, missingFonts }
})

const checks = computed(() => {
    const last = read.value
    if (!last) return null
    const front = parseFrontMatter(last.markdown)
    return validateDocument(
        {
            kind: front.kind,
            template: front.template !== null,
            pages: last.pdf?.pages ?? shown.value?.pages ?? 0,
            bytes: last.bytes,
            pdf: last.pdf,
            markdown: last.markdown,
            keywords: props.keywords ?? null,
            missingFonts: last.missingFonts,
        },
        settings.value,
    )
})
const issues = computed(() => validationIssues(checks.value ?? []))
// Out of the checks that ran: a skipped one neither passed nor warned.
const checkCounts = computed(() => {
    const passed = (checks.value ?? []).filter((check) => check.status === 'pass').length
    return { passed: formatNumber(passed), total: formatNumber(passed + issues.value) }
})

const emptyText = computed(() =>
    failed.value ? t('resume.renderPreview.noPdf') : t('resume.renderPreview.rendering'),
)

function formatDuration(ms: number) {
    if (ms < 1000)
        return t('resume.renderPreview.milliseconds', { ms: formatNumber(Math.round(ms)) })
    const seconds = formatNumber(ms / 1000, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    return t('resume.renderPreview.seconds', { seconds })
}
</script>
