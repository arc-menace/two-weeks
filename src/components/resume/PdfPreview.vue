<template>
    <section class="flex h-full min-h-0 flex-col" :aria-label="$t('resume.pdfPreview.label')">
        <div
            class="border-line flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 border-0 border-b-[1px] border-solid px-3 py-1 text-xs"
        >
            <div
                class="flex items-center"
                role="group"
                :aria-label="$t('resume.pdfPreview.zoom')"
                :title="$t(isMac ? 'resume.pdfPreview.zoomHintMac' : 'resume.pdfPreview.zoomHint')"
            >
                <button
                    type="button"
                    :title="$t('resume.pdfPreview.zoomOut')"
                    :aria-label="$t('resume.pdfPreview.zoomOut')"
                    :class="TOOL_BUTTON"
                    :disabled="scale <= PDF_MIN_SCALE"
                    @click="scale = steppedPdfScale(scale, 'out')"
                >
                    <IconMinus class="h-3 w-3" aria-hidden="true" />
                </button>
                <span class="text-ink-soft min-w-10 text-center tabular-nums" aria-live="polite">
                    {{ formatNumber(scale, { style: 'percent', maximumFractionDigits: 0 }) }}
                </span>
                <button
                    type="button"
                    :title="$t('resume.pdfPreview.zoomIn')"
                    :aria-label="$t('resume.pdfPreview.zoomIn')"
                    :class="TOOL_BUTTON"
                    :disabled="scale >= PDF_MAX_SCALE"
                    @click="scale = steppedPdfScale(scale, 'in')"
                >
                    <IconPlus class="h-3 w-3" aria-hidden="true" />
                </button>
                <button
                    v-for="option in zoomOptions"
                    :key="option.value"
                    type="button"
                    :title="option.label"
                    :aria-label="option.label"
                    :class="[
                        layout.pdfZoom === option.value ? TOOL_BUTTON_PRESSED : TOOL_BUTTON,
                        { 'ms-1': option.value === 'width' },
                    ]"
                    :aria-pressed="layout.pdfZoom === option.value"
                    @click="fit(option.value)"
                >
                    <component :is="option.icon" class="h-3 w-3" aria-hidden="true" />
                </button>
            </div>
            <div class="flex min-w-0 flex-1 items-center gap-2" role="status">
                <slot name="status" />
            </div>
            <slot name="actions" />
        </div>
        <slot name="message" />
        <p v-if="viewError" role="alert" class="text-danger m-0 px-3 py-2 text-sm">
            {{ $t('resume.pdfPreview.showFailed', { error: viewError }) }}
        </p>
        <div class="flex min-h-0 flex-1">
            <!-- The view stays mounted while empty, so it keeps each document's scroll. -->
            <div class="relative min-w-0 flex-1">
                <PdfView
                    v-model:scale="scale"
                    :data="data"
                    :view-key="viewKey"
                    :zoom="layout.pdfZoom"
                    @loaded="viewError = null"
                    @failed="(message) => (viewError = message)"
                />
                <div
                    v-if="!data"
                    class="bg-card absolute inset-0 flex items-center justify-center p-6"
                >
                    <p class="text-ink-faint m-0 text-sm">{{ emptyText }}</p>
                </div>
                <!-- Opaque, since it sits over the page or the backdrop depending on the zoom. -->
                <div
                    v-if="$slots.corner"
                    class="text-ink-soft bg-card border-line pointer-events-none absolute right-4 bottom-2 rounded border-[1px] border-solid px-1.5 py-0.5 text-xs"
                >
                    <slot name="corner" />
                </div>
                <!-- Over the pages, so opening it doesn't redraw them at a new width. -->
                <div class="absolute inset-y-0 end-0 flex max-w-full">
                    <slot name="side" />
                </div>
            </div>
        </div>
    </section>
</template>

<script setup lang="ts">
// The preview's frame: zoom and the pages. What goes in the status,
// actions, corner and side slots depends on whether the PDF is rendered or a file.
import { computed, ref, watch, type Component } from 'vue'
import { isMac } from '../../composables/macFullScreen'
import {
    PDF_MAX_SCALE,
    PDF_MIN_SCALE,
    steppedPdfScale,
    useResumeLayout,
    type PdfZoom,
} from '../../composables/resumeLayout'
import IconFitWidth from '../../assets/icons/arrows-left-right.svg?component'
import IconFitPage from '../../assets/icons/expand.svg?component'
import IconMinus from '../../assets/icons/minus.svg?component'
import IconPlus from '../../assets/icons/plus.svg?component'
import { formatNumber, t } from '../../i18n'
import PdfView from './PdfView.vue'
import { TOOL_BUTTON, TOOL_BUTTON_PRESSED } from './toolButton'

const props = defineProps<{
    data: Uint8Array | null
    viewKey: string
    emptyText: string
}>()

const zoomOptions = computed<{ value: PdfZoom; label: string; icon: Component }[]>(() => [
    { value: 'width', label: t('resume.pdfPreview.fitWidth'), icon: IconFitWidth },
    { value: 'page', label: t('resume.pdfPreview.fitPage'), icon: IconFitPage },
])

const layout = useResumeLayout()
const viewError = ref<string | null>(null)

/** The wheel's zoom on top of the fit; per view, not kept. */
const scale = ref(1)

/** A fit button also undoes the wheel's zoom, the active one included. */
function fit(zoom: PdfZoom) {
    layout.pdfZoom = zoom
    scale.value = 1
}

watch(
    () => [props.viewKey, props.data == null],
    () => (viewError.value = null),
)
</script>
