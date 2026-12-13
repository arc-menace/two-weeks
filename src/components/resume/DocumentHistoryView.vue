<template>
    <div class="flex h-full min-h-0">
        <nav
            class="border-line flex w-60 flex-none flex-col border-0 border-e-[1px] border-solid"
            :aria-label="$t('resume.documentHistoryView.versions')"
        >
            <p class="text-ink-soft m-0 px-3 py-2 text-xs">
                {{ $t('resume.documentHistoryView.versionsOf', { name }) }}
            </p>
            <p v-if="error" role="alert" class="text-danger m-0 px-3 py-1 text-sm">
                {{ error }}
            </p>
            <p v-else-if="versions && !versions.length" class="text-ink-faint m-0 px-3 text-sm">
                {{ $t('resume.documentHistoryView.noVersions') }}
            </p>
            <ul class="m-0 min-h-0 flex-1 list-none overflow-y-auto p-1">
                <li v-for="(version, i) in versions ?? []" :key="version.oid">
                    <button
                        type="button"
                        class="flex w-full cursor-pointer flex-col gap-0.5 rounded-md border-0 bg-transparent px-2 py-1.5 text-start"
                        :class="
                            selected?.oid === version.oid
                                ? 'bg-brand-50 text-ink'
                                : 'text-ink-soft hover:bg-paper'
                        "
                        :aria-current="selected?.oid === version.oid || undefined"
                        @click="select(version)"
                    >
                        <span class="text-sm font-medium">
                            {{ formatTime(version.date) }}
                            <span v-if="i === 0" class="text-ink-faint text-xs">{{
                                $t('resume.documentHistoryView.latest')
                            }}</span>
                        </span>
                        <span class="truncate text-xs" :title="version.message">
                            {{ version.message }}
                        </span>
                    </button>
                </li>
            </ul>
        </nav>
        <div class="flex min-w-0 flex-1 flex-col">
            <div
                class="border-line flex min-h-10 flex-none flex-wrap items-center gap-x-3 gap-y-1 border-0 border-b-[1px] border-solid px-3 py-1 text-xs"
            >
                <div
                    class="flex items-center"
                    role="group"
                    :aria-label="$t('resume.documentHistoryView.show')"
                >
                    <button
                        v-for="option in SHOWS"
                        :key="option.value"
                        type="button"
                        class="cursor-pointer rounded-md border-0 px-2 py-1 text-xs transition-colors"
                        :class="
                            show === option.value
                                ? 'bg-paper text-ink font-medium'
                                : 'text-ink-soft hover:text-ink bg-transparent'
                        "
                        :aria-pressed="show === option.value"
                        @click="show = option.value"
                    >
                        {{ $t(option.label) }}
                    </button>
                </div>
                <span class="text-danger min-w-0 flex-1 truncate" role="status">
                    {{ restoreError }}
                </span>
                <AppButton
                    color="primary"
                    variant="tonal"
                    size="small"
                    :disabled="!selected || restoring"
                    @click="restore"
                >
                    {{ $t('resume.documentHistoryView.restore') }}
                </AppButton>
            </div>
            <p v-if="!selected" class="text-ink-faint m-0 p-6 text-sm">
                {{ $t('resume.documentHistoryView.pickVersion') }}
            </p>
            <template v-else-if="show === 'changes'">
                <p
                    v-if="original.status === 'failed'"
                    role="alert"
                    class="text-danger m-0 p-6 text-sm"
                >
                    {{ $t('resume.documentHistoryView.readFailed', { error: original.error }) }}
                </p>
                <p v-else-if="original.status !== 'done'" class="text-ink-faint m-0 p-6 text-sm">
                    {{ $t('common.loading') }}
                </p>
                <DocumentDiff
                    v-else
                    class="min-h-0 flex-1"
                    :original="original.value"
                    :model="model"
                    :labels="[formatTime(selected.date), $t('resume.documentHistoryView.now')]"
                />
            </template>
            <div v-else class="min-h-0 flex-1">
                <PdfPreview
                    :data="requestValue(pdf)"
                    :view-key="`version:${selected.oid}`"
                    :empty-text="$t('resume.documentHistoryView.rendering')"
                >
                    <template #status>
                        <span class="text-ink-soft">{{ formatTime(selected.date) }}</span>
                    </template>
                    <template #message>
                        <p
                            v-if="pdf.status === 'failed'"
                            role="alert"
                            class="text-danger m-0 px-3 py-2 text-sm"
                        >
                            {{
                                $t('resume.documentHistoryView.renderFailed', {
                                    error: pdf.error,
                                })
                            }}
                        </p>
                    </template>
                </PdfPreview>
            </div>
        </div>
        <ConfirmDialog ref="confirm" />
    </div>
</template>

<script setup lang="ts">
// A document's versions from the folder's history (sc-156): pick one to see it
// beside the buffer, or rendered, and restore it.
import { computed, ref, useTemplateRef, watch } from 'vue'
import type { monaco } from '../../composables/monaco'
import { dateFormatter, t } from '../../i18n'
import { requestError, requestValue, useRequest } from '../../composables/request'
import type { DocumentFile, DocumentVersion } from '../../shared/documents'
import ConfirmDialog from '../ui/ConfirmDialog.vue'
import DocumentDiff from './DocumentDiff.vue'
import PdfPreview from './PdfPreview.vue'
import AppButton from '../ui/AppButton.vue'

export type HistoryApi = Pick<
    Window['api'],
    | 'documentVersions'
    | 'readDocumentVersion'
    | 'renderDocumentVersion'
    | 'restoreDocumentVersion'
    | 'readRenderedPdf'
>

const props = withDefaults(
    defineProps<{
        path: string
        model: monaco.editor.ITextModel
        dirty: boolean
        api?: HistoryApi
    }>(),
    { api: () => window.api },
)
const emit = defineEmits<{ restored: [file: DocumentFile] }>()

const SHOWS = [
    { value: 'changes', label: 'resume.documentHistoryView.showChanges' },
    { value: 'pdf', label: 'resume.documentHistoryView.showPdf' },
] as const

const name = computed(() => props.path.split('/').pop() ?? props.path)
const versionsRead = useRequest<DocumentVersion[]>()
// The last list stays up while a reload runs or after one fails, so a restore doesn't blank it.
const versions = computed<DocumentVersion[] | null>(
    (last) => requestValue(versionsRead.state.value) ?? last ?? null,
)
const error = computed(() => requestError(versionsRead.state.value))
const selected = ref<DocumentVersion | null>(null)
const show = ref<'changes' | 'pdf'>('changes')
const originalRead = useRequest<string>()
const original = originalRead.state
const pdfRead = useRequest<Uint8Array>()
const pdf = pdfRead.state
const restoreRun = useRequest<void>()
const restoring = computed(() => restoreRun.state.value.status === 'loading')
const restoreError = computed(() => requestError(restoreRun.state.value))
const confirm = useTemplateRef<InstanceType<typeof ConfirmDialog>>('confirm')

const formatTime = (date: Date) =>
    dateFormatter({
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    }).format(new Date(date))

const load = () => versionsRead.run(undefined, () => props.api.documentVersions(props.path))

watch(() => props.path, load, { immediate: true })

// The same version stays picked after a reload, when it is still listed.
watch(versions, (list) => {
    if (list) selected.value = list.find((v) => v.oid === selected.value?.oid) ?? null
})

watch(
    () => [selected.value?.oid, show.value] as const,
    () => {
        // Both, so a read for the view or version just left can't land later.
        originalRead.reset()
        pdfRead.reset()
        const version = selected.value
        if (!version) return
        if (show.value === 'changes') {
            void originalRead.run(undefined, () =>
                props.api.readDocumentVersion(version.oid, version.path),
            )
        } else {
            void pdfRead.run(undefined, async () => {
                const result = await props.api.renderDocumentVersion(version.oid, version.path)
                if (!result.ok) throw new Error(result.message)
                return props.api.readRenderedPdf(result.pdfPath)
            })
        }
    },
)

function select(version: DocumentVersion) {
    // A restore still running keeps going; only its old failure is cleared.
    if (restoreRun.state.value.status === 'failed') restoreRun.reset()
    selected.value = version
}

async function restore() {
    const version = selected.value
    if (!version) return
    const yes = await confirm.value?.ask({
        title: t('resume.documentHistoryView.confirmTitle'),
        message: t(
            props.dirty
                ? 'resume.documentHistoryView.confirmMessageDirty'
                : 'resume.documentHistoryView.confirmMessage',
            { name: name.value, date: formatTime(version.date) },
        ),
        confirm: t('resume.documentHistoryView.confirmRestore'),
    })
    if (!yes) return
    await restoreRun.run(undefined, async () => {
        const file = await props.api.restoreDocumentVersion(props.path, version.oid, version.path)
        emit('restored', file)
        await load()
    })
}
</script>
