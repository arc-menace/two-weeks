<template>
    <!-- Native <dialog> for the same reasons as NewCompanyModal. -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto max-h-[90vh] w-[min(36rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        aria-labelledby="resume-build-title"
        @close="open = false"
    >
        <form class="flex flex-col gap-4 p-5" @submit.prevent="submit">
            <h2 id="resume-build-title" class="text-lg font-semibold">
                {{ $t('resume.resumeBuildDialog.title') }}
            </h2>
            <p class="text-ink-soft m-0 text-sm">
                {{ $t('resume.resumeBuildDialog.intro') }}
            </p>

            <p v-if="!loaded" class="text-ink-soft m-0 text-sm">
                {{ $t('resume.resumeBuildDialog.looking') }}
            </p>
            <template v-else>
                <TemplatePicker
                    v-if="templates.length"
                    id="resume-build-source"
                    v-model="source"
                    :label="$t('resume.resumeBuildDialog.template')"
                    :templates="templates"
                />
                <SelectField
                    v-if="others.length"
                    id="resume-build-other"
                    v-model="otherSource"
                    :label="
                        templates.length
                            ? $t('resume.resumeBuildDialog.otherResume')
                            : $t('resume.resumeBuildDialog.startFrom')
                    "
                    :options="otherOptions"
                />
                <p
                    v-if="!templates.length && !others.length"
                    role="alert"
                    class="text-danger m-0 text-sm"
                >
                    {{ $t('resume.resumeBuildDialog.nothingToStartFrom') }}
                </p>
                <p v-if="dirtyPaths?.has(source)" class="text-ink-soft m-0 text-sm break-words">
                    {{ $t('resume.resumeBuildDialog.unsavedEdits') }}
                </p>

                <TextField
                    id="resume-build-role"
                    v-model="targetRole"
                    :label="$t('resume.resumeBuildDialog.targetRole')"
                    :placeholder="$t('resume.resumeBuildDialog.targetRolePlaceholder')"
                />
                <TextField
                    id="resume-build-pages"
                    v-model="maxPages"
                    :label="$t('resume.resumeBuildDialog.maxPages')"
                    type="number"
                    :suffix="$t('resume.resumeBuildDialog.pagesSuffix')"
                    input-class="w-20"
                    min="1"
                    :max="MAX_PAGE_LIMIT"
                    :error="pagesError"
                />

                <SelectField
                    id="resume-build-listing"
                    v-model="listing"
                    :label="$t('resume.resumeBuildDialog.jobDescription')"
                    searchable
                    :options="listingOptions"
                />
                <AutoGrowTextarea
                    v-if="listing === PASTE"
                    id="resume-build-description"
                    v-model="jobDescription"
                    :label="$t('resume.resumeBuildDialog.pasteDescription')"
                    :min-rows="4"
                    :max-rows="10"
                />

                <fieldset class="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
                    <legend class="text-ink mb-1.5 p-0 text-sm font-medium">
                        {{ $t('resume.resumeBuildDialog.experiences') }}
                    </legend>
                    <p v-if="!experiences.length" class="text-ink-soft m-0 text-sm">
                        {{ $t('resume.resumeBuildDialog.noExperiences') }}
                    </p>
                    <div class="flex max-h-48 flex-col gap-1 overflow-y-auto">
                        <label
                            v-for="e in experiences"
                            :key="e.id"
                            class="flex items-center gap-2 text-sm"
                        >
                            <input
                                v-model="included"
                                type="checkbox"
                                class="accent-brand-500"
                                :value="e.id"
                            />
                            <span class="min-w-0 truncate">{{ e.label }}</span>
                        </label>
                    </div>
                </fieldset>

                <TextField
                    id="resume-build-name"
                    v-model="name"
                    :label="$t('resume.resumeBuildDialog.name')"
                />
                <p class="text-ink-soft m-0 text-sm break-words">
                    {{ $t('resume.resumeBuildDialog.savedIn', { folder }) }}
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
                    color="ai"
                    size="small"
                    type="submit"
                    :loading="busy"
                    :disabled="!ready"
                >
                    {{ $t('resume.resumeBuildDialog.build') }}
                </AppButton>
            </div>
        </form>
    </dialog>
</template>

<script setup lang="ts">
// "New resume with AI" (sc-297): the build's setup as a form rather than questions in
// the chat, since each answer is a fixed choice the app needs before the chat starts
// (the copy, the journal it is sent, the listing). Main makes the document; the page
// then opens it and sends the chat's first message.
import { computed, ref, useTemplateRef, watch } from 'vue'
import { ipcErrorMessage } from '../../composables/ipcError'
import { compareText, formatNumber, t } from '../../i18n'
import {
    applicationDocumentName,
    DEFAULT_COPY_FOLDER,
    applicationFolder,
} from '../../shared/documentStarters'
import { templatesOf } from '../../shared/documents'
import type { ResumeBuildInput, ResumeBuildResult } from '../../shared/resumeBuild'
import {
    DEFAULT_VALIDATION_SETTINGS,
    MAX_PAGE_LIMIT,
    isValidPageLimit,
} from '../../shared/resumeValidation'
import { useApplicationStore } from '../../store/applications'
import { useDocumentStore } from '../../store/documents'
import { useJournalStore } from '../../store/journal'
import { useUserStore } from '../../store/user'
import AppButton from '../ui/AppButton.vue'
import AutoGrowTextarea from '../ui/AutoGrowTextarea.vue'
import SelectField from '../ui/SelectField.vue'
import TextField from '../ui/TextField.vue'
import TemplatePicker from './TemplatePicker.vue'

/** The listing select's values besides an application's id. */
const NONE = ''
const PASTE = 'paste'

const props = defineProps<{
    dirtyPaths?: Set<string>
    /** The application it was opened from; picked as the job description each time it opens. */
    trackerId?: string | null
}>()
const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ created: [result: ResumeBuildResult] }>()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const documentStore = useDocumentStore()
const applicationStore = useApplicationStore()
const journalStore = useJournalStore()
const userStore = useUserStore()

const loaded = ref(false)
/** A document path; '' only when there is nothing to copy. */
const source = ref('')
const targetRole = ref('')
const maxPages = ref<string | number | null>(DEFAULT_VALIDATION_SETTINGS.maxPages)
const listing = ref(NONE)
const jobDescription = ref('')
const included = ref<string[]>([])
const name = ref('')
const busy = ref(false)
const error = ref<string | null>(null)

const entries = computed(() => documentStore.entries ?? [])
const templates = computed(() => templatesOf(entries.value, 'resume'))
/** Resumes that aren't templates, such as one tailored for an earlier application. */
const others = computed(() =>
    entries.value
        .filter((e) => e.type === 'document' && !e.template && e.kind === 'resume')
        .map((e) => ({ value: e.path, label: e.path }))
        .sort((a, b) => compareText()(a.label, b.label)),
)
const otherOptions = computed(() => [
    ...(templates.value.length
        ? [{ value: '', label: t('resume.resumeBuildDialog.useTemplate') }]
        : []),
    ...others.value,
])
/** The picked resume, '' while a template is picked; '' picks the default template back. */
const otherSource = computed({
    get: () => (others.value.some((o) => o.value === source.value) ? source.value : ''),
    set: (path: string) => (source.value = path || (templates.value[0]?.path ?? '')),
})

const experiences = computed(() =>
    journalStore.workExperiences.map((e) => ({
        id: e.id,
        label:
            [e.title, e.company?.name].filter((p) => p?.trim()).join(' · ') ||
            t('resume.resumeBuildDialog.untitledJob'),
    })),
)

const trackers = computed(() => applicationStore.activeApplicationTrackers)
const listingOptions = computed(() => [
    { value: NONE, label: t('resume.resumeBuildDialog.noListing') },
    { value: PASTE, label: t('resume.resumeBuildDialog.pasteOne') },
    ...trackers.value
        .map((tracker) => ({
            value: tracker.id,
            label:
                [tracker.jobListing.company?.name, tracker.jobListing.jobTitle]
                    .filter((p) => p?.trim())
                    .join(' - ') || t('resume.resumeBuildDialog.untitledApplication'),
        }))
        .sort((a, b) => compareText()(a.label, b.label)),
])
const tracker = computed(() => trackers.value.find((t) => t.id === listing.value) ?? null)
const folder = computed(() =>
    tracker.value
        ? applicationFolder(
              tracker.value.jobListing.company?.name,
              tracker.value.jobListing.jobTitle,
          )
        : DEFAULT_COPY_FOLDER,
)

/** The name and target role the picked listing suggests. */
const suggested = computed(() => ({
    name: applicationDocumentName('resume', tracker.value?.jobListing),
    targetRole: tracker.value?.jobListing.jobTitle.trim() ?? '',
}))

// Each follows the listing until the user types their own.
watch(suggested, (next, prev) => {
    if (name.value === prev.name) name.value = next.name
    if (targetRole.value === prev.targetRole) targetRole.value = next.targetRole
})

const pagesError = computed(() =>
    isValidPageLimit(maxPages.value)
        ? undefined
        : t('resume.resumeBuildDialog.pagesError', { max: formatNumber(MAX_PAGE_LIMIT) }),
)
const ready = computed(
    () =>
        loaded.value &&
        !busy.value &&
        !!source.value &&
        !!name.value.trim() &&
        !pagesError.value &&
        (listing.value !== PASTE || !!jobDescription.value.trim()),
)

async function load() {
    try {
        await documentStore.loadIndex()
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        source.value = templates.value[0]?.path ?? others.value[0]?.value ?? ''
        loaded.value = true
    }
}

watch(open, (isOpen) => {
    if (isOpen) {
        source.value = ''
        maxPages.value =
            userStore.user?.resumeValidation?.maxPages ?? DEFAULT_VALIDATION_SETTINGS.maxPages
        listing.value = trackers.value.some((t) => t.id === props.trackerId)
            ? props.trackerId!
            : NONE
        jobDescription.value = ''
        included.value = experiences.value.map((e) => e.id)
        name.value = suggested.value.name
        targetRole.value = suggested.value.targetRole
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

/** What main is sent; every experience picked sends null, so one added meanwhile isn't left out. */
function input(): ResumeBuildInput {
    const all = experiences.value.every((e) => included.value.includes(e.id))
    return {
        sourcePath: source.value,
        name: name.value.trim(),
        targetRole: targetRole.value.trim(),
        maxPages: Number(maxPages.value),
        experienceIds: all ? null : [...included.value],
        applicationTrackerId: tracker.value?.id ?? null,
        jobDescription: listing.value === PASTE ? jobDescription.value.trim() : null,
    }
}

async function submit() {
    if (!ready.value) return
    busy.value = true
    error.value = null
    try {
        const sent = input()
        const result = await window.api.createResumeBuild(sent)
        // Main linked it, which the application's card shows.
        if (sent.applicationTrackerId)
            await applicationStore.refreshApplicationTracker(sent.applicationTrackerId)
        emit('created', result)
        close()
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        busy.value = false
    }
}
</script>
