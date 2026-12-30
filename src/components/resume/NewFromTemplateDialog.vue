<template>
    <!-- Native <dialog> for the same reasons as NewCompanyModal. -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto w-[min(36rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        aria-labelledby="new-from-template-title"
        @close="open = false"
    >
        <form class="flex flex-col gap-4 p-5" @submit.prevent="submit">
            <h2 id="new-from-template-title" class="text-lg font-semibold">
                {{ $t('resume.newFromTemplateDialog.title') }}
            </h2>

            <SelectField
                id="new-from-template-kind"
                v-model="kind"
                :label="$t('resume.newFromTemplateDialog.kind')"
                :options="kindOptions"
            />

            <p v-if="!loaded" class="text-ink-soft m-0 text-sm">
                {{ $t('resume.newFromTemplateDialog.looking') }}
            </p>
            <template v-else-if="templates.length">
                <TemplatePicker
                    id="new-from-template-source"
                    v-model="source"
                    :label="$t('resume.newFromTemplateDialog.template')"
                    :templates="templates"
                />
                <p class="text-ink-soft m-0 text-sm break-words">
                    {{ $t('resume.newFromTemplateDialog.copies', { source }) }}
                    <template v-if="dirtyPaths.has(source)">
                        {{ $t('resume.newFromTemplateDialog.unsavedEdits') }}
                    </template>
                </p>
                <TextField
                    id="new-from-template-folder"
                    v-model="folder"
                    :label="$t('resume.newFromTemplateDialog.folder')"
                    :placeholder="DEFAULT_COPY_FOLDER"
                />
                <TextField
                    id="new-from-template-name"
                    v-model="name"
                    :label="$t('resume.newFromTemplateDialog.name')"
                    :placeholder="$t('resume.newFromTemplateDialog.namePlaceholder')"
                />
            </template>
            <template v-else>
                <p class="m-0 text-sm">{{ noTemplate }}</p>
                <AppButton
                    variant="tonal"
                    size="small"
                    class="self-start"
                    :loading="busy === 'starter'"
                    :disabled="!!busy"
                    @click="recreate"
                >
                    {{ $t('resume.newFromTemplateDialog.recreateStarter') }}
                </AppButton>
                <div v-if="candidates.length" class="flex items-end gap-2">
                    <SelectField
                        id="new-from-template-mark"
                        v-model="markPath"
                        class="min-w-0 flex-1"
                        :label="$t('resume.newFromTemplateDialog.makeTemplateFrom')"
                        :options="candidates"
                    />
                    <!-- The field's height, so the shorter button centers on its input, not its label. -->
                    <span class="flex h-11 items-center">
                        <AppButton
                            variant="flat"
                            color="primary"
                            size="small"
                            :loading="busy === 'mark'"
                            :disabled="!!busy || !markPath"
                            @click="mark"
                        >
                            {{ $t('resume.newFromTemplateDialog.makeTemplate') }}
                        </AppButton>
                    </span>
                </div>
            </template>

            <p v-if="error" role="alert" class="text-danger m-0 text-sm break-words">
                {{ error }}
            </p>

            <div class="flex justify-end gap-2">
                <AppButton variant="text" size="small" type="button" @click="close">{{
                    $t('common.cancel')
                }}</AppButton>
                <AppButton
                    variant="flat"
                    color="primary"
                    size="small"
                    type="submit"
                    :loading="busy === 'create'"
                    :disabled="!!busy || !source || !name.trim()"
                >
                    {{ $t('resume.newFromTemplateDialog.create') }}
                </AppButton>
            </div>
        </form>
    </dialog>
</template>

<script setup lang="ts">
// "New from template" (sc-149, sc-269): copies a template of a kind into a
// folder, the default picked first, each shown by its first page (sc-303). With none it offers the fixes instead of the form.
import { computed, ref, useTemplateRef, watch } from 'vue'
import { ipcErrorMessage } from '../../composables/ipcError'
import { t } from '../../i18n'
import { DEFAULT_COPY_FOLDER } from '../../shared/documentStarters'
import { templatesOf, type DocumentFile, type DocumentKind } from '../../shared/documents'
import { useDocumentStore } from '../../store/documents'
import SelectField from '../ui/SelectField.vue'
import TextField from '../ui/TextField.vue'
import TemplatePicker from './TemplatePicker.vue'
import AppButton from '../ui/AppButton.vue'

const props = defineProps<{
    dirtyPaths: Set<string>
    /** Applied each time it opens. */
    initialKind?: DocumentKind
    initialName?: string
}>()
const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ created: [file: DocumentFile] }>()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const kind = ref<DocumentKind>('resume')
const folder = ref(DEFAULT_COPY_FOLDER)
const name = ref('')
const documentStore = useDocumentStore()
const entries = computed(() => documentStore.entries ?? [])
/** This opening's read has landed, so a list left from the last one isn't shown as current. */
const loaded = ref(false)
const source = ref('')
const markPath = ref('')
const busy = ref<'create' | 'starter' | 'mark' | null>(null)
const error = ref<string | null>(null)

const templates = computed(() => (loaded.value ? templatesOf(entries.value, kind.value) : []))
const kindOptions = computed(() => [
    { value: 'resume', label: t('resume.newFromTemplateDialog.kinds.resume') },
    { value: 'cover-letter', label: t('resume.newFromTemplateDialog.kinds.coverLetter') },
])
const noTemplate = computed(() =>
    kind.value === 'resume'
        ? t('resume.newFromTemplateDialog.noTemplate.resume')
        : t('resume.newFromTemplateDialog.noTemplate.coverLetter'),
)
const candidates = computed(() =>
    entries.value
        .filter((e) => e.type === 'document' && !e.template && e.kind === kind.value)
        .map((e) => ({ value: e.path, label: e.path })),
)

// Back to the default when the kind changes or the picked template goes.
watch(templates, (list) => {
    if (!list.some((t) => t.path === source.value)) source.value = list[0]?.path ?? ''
})
watch(candidates, (list) => {
    if (!list.some((c) => c.value === markPath.value)) markPath.value = list[0]?.value ?? ''
})
watch(kind, () => (error.value = null))

async function load() {
    try {
        await documentStore.loadIndex()
        loaded.value = true
    } catch (err) {
        error.value = ipcErrorMessage(err)
    }
}

watch(open, (isOpen) => {
    if (isOpen) {
        if (props.initialKind) kind.value = props.initialKind
        folder.value = DEFAULT_COPY_FOLDER
        name.value = props.initialName ?? ''
        source.value = ''
        error.value = null
        loaded.value = false
        dialog.value?.showModal()
        void load()
    } else if (dialog.value?.open) {
        dialog.value.close()
    }
})

function close() {
    dialog.value?.close()
}

async function run(what: NonNullable<typeof busy.value>, action: () => Promise<void>) {
    busy.value = what
    error.value = null
    try {
        await action()
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        busy.value = null
    }
}

const recreate = () =>
    run('starter', async () => {
        await documentStore.createStarter(kind.value)
    })

const mark = () =>
    run('mark', async () => {
        await documentStore.setTemplate(markPath.value, 'default')
    })

const submit = () =>
    run('create', async () => {
        if (!source.value || !name.value.trim()) return
        const file = await documentStore.newFromTemplate(
            source.value,
            folder.value.trim(),
            name.value.trim(),
        )
        emit('created', file)
        close()
    })
</script>
