<template>
    <div
        v-if="changes && !dismissed"
        role="status"
        class="bg-brand-50 border-line flex flex-none flex-wrap items-center gap-x-3 gap-y-1 border-0 border-b-[1px] border-solid px-3 py-1.5 text-sm"
    >
        <!-- Not flex-1: its zero basis squeezes the text beside the buttons instead of wrapping them. -->
        <span class="min-w-0 flex-auto wrap-anywhere">
            {{ $t('resume.templateChangesBanner.changed', { name: changes.templateName }) }}
        </span>
        <span v-if="error" role="alert" class="text-danger">{{ error }}</span>
        <!-- One item, so the buttons wrap below the message together. -->
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <!-- Text and style are separate changes with separate fixes (sc-415). -->
            <span v-if="changes.text" class="flex items-center gap-2">
                {{ $t('resume.templateChangesBanner.textChanged') }}
                <AppButton variant="tonal" size="small" @click="dialog?.showModal()">{{
                    $t('resume.templateChangesBanner.review')
                }}</AppButton>
            </span>
            <span v-if="changes.style" class="flex items-center gap-2">
                {{ $t('resume.templateChangesBanner.styleChanged') }}
                <AppButton
                    variant="tonal"
                    size="small"
                    :disabled="styleLocked"
                    :title="styleDirty ? $t('resume.styleHeader.saveFirst') : undefined"
                    @click="
                        emit('updateStyle', {
                            templatePath: changes.templatePath,
                            templateName: changes.templateName,
                            edited: changes.styleEdited,
                        })
                    "
                    >{{ $t('resume.templateChangesBanner.updateStyle') }}</AppButton
                >
            </span>
            <!-- Not primary: its teal nearly disappears on the bar's tint in dark mode. -->
            <AppButton variant="tonal" size="small" @click="markUpToDate">
                {{ $t('resume.templateChangesBanner.markUpToDate') }}
            </AppButton>
        </div>
    </div>
    <!-- Native <dialog> for the same reasons as NewCompanyModal. -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto w-[min(44rem,92vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        :aria-labelledby="titleId"
    >
        <div v-if="changes" class="flex max-h-[85vh] flex-col gap-4 p-5">
            <h2 :id="titleId" class="text-lg font-semibold">
                {{ $t('resume.templateChangesBanner.title', { name: changes.templateName }) }}
            </h2>
            <p v-if="!changes.hunks.length" class="text-ink-soft m-0 text-sm">
                {{ $t('resume.templateChangesBanner.unchanged') }}
            </p>
            <ul class="m-0 flex min-h-0 list-none flex-col gap-3 overflow-y-auto p-0">
                <li
                    v-for="(hunk, i) in changes.hunks"
                    :key="i"
                    class="border-line rounded-md border-[1px] border-solid"
                >
                    <pre class="m-0 max-h-60 overflow-auto p-2 text-xs leading-5"><span
                        v-for="(line, j) in hunk.lines"
                        :key="j"
                        class="block whitespace-pre-wrap"
                        :class="lineClass(line)"
                    >{{ line }}</span></pre>
                    <div
                        class="border-line flex items-center gap-2 border-0 border-t-[1px] border-solid px-2 py-1 text-xs"
                    >
                        <span class="text-ink-soft min-w-0 flex-1">{{ copied.get(i) }}</span>
                        <AppButton color="primary" variant="tonal" size="small" @click="copy(i)">
                            {{ copyLabel }}
                        </AppButton>
                    </div>
                </li>
            </ul>
            <div class="flex justify-end">
                <AppButton variant="text" size="small" @click="dialog?.close()">{{
                    $t('common.close')
                }}</AppButton>
            </div>
        </div>
    </dialog>
</template>

<script setup lang="ts">
// The template a document was copied from changed since (sc-157): review its
// changes, copy them into the open buffer one at a time, or mark the copy up to date.
// A changed style is its own line (sc-415), with "Update style" handed to the tabs,
// which own the replace; they remount the bar after, so it reads again.
import { computed, reactive, ref, useId, useTemplateRef, watch } from 'vue'
import { ipcErrorMessage } from '../../composables/ipcError'
import type { OpenDocument } from '../../composables/openDocuments'
import { t } from '../../i18n'
import { parseFrontMatter, withFrontMatterKey } from '../../shared/documents'
import { applyHunk, type StyleUpdate, type TemplateChanges } from '../../shared/templateChanges'
import AppButton from '../ui/AppButton.vue'

const props = withDefaults(
    defineProps<{
        doc: OpenDocument
        api?: Pick<Window['api'], 'templateChanges' | 'templateUpToDate'>
        /** The document's style has unsaved edits, which a replace would lose. */
        styleDirty?: boolean
        /** A style change is running. */
        styleBusy?: boolean
    }>(),
    { api: () => window.api, styleDirty: false, styleBusy: false },
)
const emit = defineEmits<{
    save: []
    updateStyle: [update: StyleUpdate]
}>()

const styleLocked = computed(() => props.styleDirty || props.styleBusy)

const titleId = `template-changes-${useId()}`
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const changes = ref<TemplateChanges | null>(null)
const dismissed = ref(false)
const error = ref<string | null>(null)
/** What each copied hunk did, by index. */
const copied = reactive(new Map<number, string>())

const copyLabel = computed(() =>
    parseFrontMatter(props.doc.model.getValue()).kind === 'cover-letter'
        ? t('resume.templateChangesBanner.copyTo.coverLetter')
        : t('resume.templateChangesBanner.copyTo.resume'),
)

async function load() {
    try {
        changes.value = await props.api.templateChanges(props.doc.path)
        dismissed.value = false
        copied.clear()
    } catch (err) {
        // Logged, not shown: the banner is only a hint and the document works without it.
        console.error('[template changes] not read:', err)
        changes.value = null
    }
}

watch(() => props.doc.path, load, { immediate: true })

function lineClass(line: string) {
    if (line.startsWith('+')) return 'bg-brand-500/10 text-ink'
    if (line.startsWith('-')) return 'bg-danger/10 text-ink-soft line-through'
    return 'text-ink-faint'
}

function copy(i: number) {
    const hunk = changes.value?.hunks[i]
    if (!hunk) return
    const result = applyHunk(props.doc.model.getValue(), hunk)
    props.doc.replace(result.text)
    copied.set(
        i,
        result.matched
            ? t('resume.templateChangesBanner.copiedAt', { line: result.line })
            : t('resume.templateChangesBanner.notFound', { line: result.line }),
    )
}

async function markUpToDate() {
    error.value = null
    try {
        const value = await props.api.templateUpToDate(props.doc.path)
        const wasClean = !props.doc.dirty
        const next = withFrontMatterKey(props.doc.model.getValue(), 'forkedFrom', value)
        if (next === null) {
            error.value = t('resume.templateChangesBanner.fixSettings')
            return
        }
        props.doc.replace(next)
        if (wasClean) emit('save')
        dismissed.value = true
    } catch (err) {
        error.value = ipcErrorMessage(err)
    }
}
</script>
