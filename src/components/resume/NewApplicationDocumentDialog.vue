<template>
    <!-- Native <dialog> for the same reasons as NewCompanyModal. -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto w-[min(36rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        aria-labelledby="new-application-document-title"
        @close="open = false"
    >
        <form class="flex flex-col gap-4 p-5" @submit.prevent="submit">
            <h2 id="new-application-document-title" class="text-lg font-semibold">
                {{ text.title }}
            </h2>

            <p v-if="!loaded" class="text-ink-soft m-0 text-sm">
                {{ $t('resume.newApplicationDocumentDialog.looking') }}
            </p>
            <template v-else>
                <TemplatePicker
                    v-if="templates.length"
                    id="new-application-document-source"
                    v-model="source"
                    :label="$t('resume.newApplicationDocumentDialog.startFrom')"
                    :templates="templates"
                />
                <SelectField
                    v-if="copies.length"
                    id="new-application-document-copy"
                    v-model="copySource"
                    :label="
                        templates.length
                            ? text.copyOther
                            : $t('resume.newApplicationDocumentDialog.startFrom')
                    "
                    :options="copyOptions"
                />
                <p v-if="!templates.length" role="alert" class="text-danger m-0 text-sm">
                    {{ text.noTemplate }}
                </p>
                <p v-if="dirtyPaths?.has(source)" class="text-ink-soft m-0 text-sm break-words">
                    {{ $t('resume.newApplicationDocumentDialog.unsavedEdits') }}
                </p>
                <TextField
                    id="new-application-document-name"
                    v-model="name"
                    :label="$t('resume.newApplicationDocumentDialog.name')"
                />
                <p class="text-ink-soft m-0 text-sm break-words">
                    {{ $t('resume.newApplicationDocumentDialog.savedIn', { folder }) }}
                </p>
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
                    :loading="busy"
                    :disabled="busy || !loaded || !source || !name.trim()"
                >
                    {{ $t('resume.newApplicationDocumentDialog.create') }}
                </AppButton>
            </div>
        </form>
    </dialog>
</template>

<script setup lang="ts">
// "New resume" / "New cover letter" for an application (sc-257): copies a
// template, or another application's document, into the application's folder
// and links it. Only the file name is the user's; the app owns the folder.
import { computed, ref, useTemplateRef, watch } from 'vue'
import { ipcErrorMessage } from '../../composables/ipcError'
import { compareText, t } from '../../i18n'
import type { ApplicationTracker } from '../../models'
import { applicationDocumentName, applicationFolder } from '../../shared/documentStarters'
import { templatesOf, type DocumentFile, type DocumentKind } from '../../shared/documents'
import { useApplicationStore } from '../../store/applications'
import { useDocumentStore } from '../../store/documents'
import SelectField from '../ui/SelectField.vue'
import TextField from '../ui/TextField.vue'
import TemplatePicker from './TemplatePicker.vue'
import AppButton from '../ui/AppButton.vue'

const props = defineProps<{
    tracker: ApplicationTracker | null
    kind: DocumentKind
    dirtyPaths?: Set<string>
}>()
const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ created: [file: DocumentFile] }>()

const applicationStore = useApplicationStore()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const documentStore = useDocumentStore()
const entries = computed(() => documentStore.entries)
const loaded = ref(false)
/** A document path; '' only when there is nothing to copy. */
const source = ref('')
const name = ref('')
const busy = ref(false)
const error = ref<string | null>(null)

// Whole sentences per kind, since the kind's name can't be dropped into one.
const text = computed(() =>
    props.kind === 'resume'
        ? {
              title: t('resume.newApplicationDocumentDialog.title.resume'),
              copyOther: t('resume.newApplicationDocumentDialog.copyOther.resume'),
              noTemplate: t('resume.newApplicationDocumentDialog.noTemplate.resume'),
          }
        : {
              title: t('resume.newApplicationDocumentDialog.title.coverLetter'),
              copyOther: t('resume.newApplicationDocumentDialog.copyOther.coverLetter'),
              noTemplate: t('resume.newApplicationDocumentDialog.noTemplate.coverLetter'),
          },
)
const folder = computed(() =>
    props.tracker
        ? applicationFolder(
              props.tracker.jobListing.company?.name,
              props.tracker.jobListing.jobTitle,
          )
        : '',
)
const templates = computed(() => templatesOf(entries.value ?? [], props.kind))

/** Documents of this kind linked to an application, labelled by it. */
const copies = computed(() => {
    return (entries.value ?? []).flatMap((e) => {
        const tracker =
            !e.template && e.kind === props.kind ? documentStore.links.trackerOf(e.path) : null
        if (!tracker) return []
        const { company, jobTitle } = tracker.jobListing
        const app = [company?.name, jobTitle].filter((p) => p?.trim()).join(' - ')
        const application = app || t('resume.newApplicationDocumentDialog.untitledApplication')
        const label = t('resume.newApplicationDocumentDialog.copyOption', {
            application,
            name: e.name,
        })
        return [{ value: e.path, label }]
    })
})
const copyOptions = computed(() => [
    ...(templates.value.length
        ? [{ value: '', label: t('resume.newApplicationDocumentDialog.useTemplate') }]
        : []),
    ...[...copies.value].sort((a, b) => compareText()(a.label, b.label)),
])
/** The picked copy, '' while a template is picked; '' picks the default template back. */
const copySource = computed({
    get: () => (copies.value.some((c) => c.value === source.value) ? source.value : ''),
    set: (path: string) => (source.value = path || (templates.value[0]?.path ?? '')),
})

async function load() {
    try {
        await documentStore.loadIndex()
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        // The default template, else the first other document.
        source.value = templates.value[0]?.path ?? copyOptions.value[0]?.value ?? ''
        loaded.value = true
    }
}

watch(open, (isOpen) => {
    if (isOpen) {
        source.value = ''
        name.value = applicationDocumentName(props.kind, props.tracker?.jobListing)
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

async function submit() {
    if (!props.tracker || !source.value || !name.value.trim()) return
    busy.value = true
    error.value = null
    try {
        const file = await applicationStore.createApplicationDocument({
            applicationTrackerId: props.tracker.id,
            kind: props.kind,
            name: name.value.trim(),
            sourcePath: source.value,
        })
        emit('created', file)
        close()
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        busy.value = false
    }
}
</script>
