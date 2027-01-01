<template>
    <!-- Native <dialog> for the same reasons as NewCompanyModal: focus trap,
         inert backdrop and Escape come with showModal(). A fixed height, so
         adding pay rows scrolls the body between the title and buttons
         instead of growing the modal; the company picker's list hangs inside
         it. -->
    <dialog
        ref="dialog"
        :aria-labelledby="titleId"
        class="bg-raised text-ink m-auto w-[min(64rem,94vw)] overflow-hidden border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        @close="onClose"
        @keydown="onKeydown"
        @cancel="onCancel"
    >
        <form class="flex h-[min(48rem,90vh)] flex-col" @submit.prevent="submit">
            <div class="flex items-baseline gap-4 px-5 pt-5 pb-3">
                <h2 :id="titleId" class="text-lg font-semibold">
                    {{ $t('application.newApplicationModal.title') }}
                </h2>
                <AppButton
                    variant="flat"
                    color="primary"
                    size="small"
                    type="button"
                    class="text-raised! ms-auto"
                    :disabled="saving"
                    @click="switchToImport"
                >
                    {{ $t('application.newApplicationModal.importFromSpreadsheet') }}
                </AppButton>
            </div>

            <!-- The right margin insets the scrollbar from the modal's edge; with
                 pe-3 the content still lines up with the title's px-5. -->
            <div class="me-page-gap min-h-0 flex-1 overflow-y-auto ps-5 pe-3 pt-1 pb-4">
                <!-- Saved by default: most listings are saved now and applied to later. -->
                <div class="mb-6 flex flex-wrap items-start gap-4">
                    <div class="w-40">
                        <SelectField
                            id="new-application-start"
                            v-model="startKind"
                            :label="$t('application.newApplicationModal.status')"
                            :options="startOptions"
                        />
                    </div>
                    <TextField
                        id="new-application-start-date"
                        v-model="startDay"
                        type="date"
                        :label="
                            startKind === 'applied'
                                ? $t('application.newApplicationModal.dateApplied')
                                : $t('application.newApplicationModal.dateSaved')
                        "
                        :max="today"
                        :error="startProblem ?? undefined"
                    />
                </div>
                <JobListingFields
                    id="new-application"
                    v-model="listing"
                    v-model:company-term="companyName"
                    :company-term-logo="companyLogo"
                    :title-placeholder="titlePlaceholder"
                >
                    <template #url>
                        <TextField
                            id="new-application-url"
                            data-tour="new-application-url"
                            v-model="listing.jobListingUrl"
                            type="url"
                            :label="$t('application.newApplicationModal.url')"
                            :placeholder="$t('application.newApplicationModal.urlPlaceholder')"
                            :input-class="urlLoading ? 'w-full pe-10' : 'w-full'"
                            @input="onUrlPaste"
                        >
                            <!-- Drawn over the input's end rather than beside it, so the
                                 field doesn't narrow while it spins. -->
                            <template #trailing>
                                <ProgressRing
                                    v-if="urlLoading"
                                    :size="18"
                                    :width="2"
                                    class="text-ink-soft relative -ms-[2.375rem] flex-none"
                                    :aria-label="
                                        $t('application.newApplicationModal.readingListing')
                                    "
                                />
                            </template>
                        </TextField>
                        <!-- A warning, not a block: reapplying to a reposted listing is legitimate. -->
                        <div
                            v-if="duplicateWarning"
                            class="text-warning -mt-3 flex items-center gap-1 text-xs"
                            role="status"
                        >
                            <IconWarning class="h-3 w-3 flex-none" aria-hidden="true" />
                            {{ duplicateWarning }}
                        </div>
                        <div
                            v-if="onLinkedIn || ledToLinkedIn"
                            class="text-ink-soft -mt-3 flex items-start gap-1 text-xs"
                            role="status"
                        >
                            <IconInfo class="mt-0.5 h-3 w-3 flex-none" aria-hidden="true" />
                            {{ $t('application.newApplicationModal.linkedInNotRead') }}
                        </div>
                        <div
                            v-if="showPageError"
                            class="text-ink-soft -mt-3 flex items-center gap-1 text-xs"
                        >
                            <span :title="pageError ?? undefined">{{
                                $t('application.newApplicationModal.pageError')
                            }}</span>
                            <!-- A fixed slot, so Retry doesn't shift when it spins. -->
                            <span class="flex h-3 w-3 flex-none items-center justify-center">
                                <ProgressRing
                                    v-if="pageLoading"
                                    :size="12"
                                    :width="1.5"
                                    :aria-label="$t('application.newApplicationModal.retrying')"
                                />
                            </span>
                            <AppButton
                                variant="tonal"
                                size="x-small"
                                type="button"
                                :disabled="pageLoading"
                                @click="retryPage"
                            >
                                {{ $t('common.retry') }}
                            </AppButton>
                        </div>
                        <!-- After a read, for a page the parsers read poorly. Less pulled up than the
                             status line above, so the url field's focus ring clears the button. -->
                        <div v-if="canReadWithAi" class="-mt-2 flex items-center gap-2 text-xs">
                            <AppButton
                                variant="tonal"
                                size="x-small"
                                color="ai"
                                type="button"
                                :loading="aiLoading"
                                @click="readWithAi"
                            >
                                <IconSparkles class="me-1 h-3 w-3" aria-hidden="true" />
                                {{ $t('application.newApplicationModal.readWithAi') }}
                            </AppButton>
                            <span
                                v-if="aiLoading"
                                class="text-ink-soft tabular-nums"
                                :aria-label="$t('application.newApplicationModal.aiElapsed')"
                            >
                                {{ aiElapsedText }}
                            </span>
                            <span
                                v-if="usedAi && pageError"
                                class="text-ink-soft"
                                :title="pageError"
                            >
                                {{ $t('application.newApplicationModal.aiFailed') }}
                            </span>
                        </div>
                    </template>
                    <template #origin>
                        <OriginField id="new-application-origin" v-model="origin" />
                    </template>
                    <template #pay>
                        <CompensationEditor
                            id="new-application-pay"
                            v-model="compensation"
                            :show-totals="false"
                        />
                    </template>
                </JobListingFields>
            </div>

            <div
                class="border-line flex items-center gap-2 border-t [border-top-style:solid] px-5 py-3"
            >
                <p v-if="error" role="alert" class="text-danger text-sm">{{ error }}</p>
                <p
                    v-else-if="listing.jobTitle.trim() && listingProblem"
                    class="text-ink-soft text-sm"
                >
                    {{ listingProblem }}
                </p>
                <CompensationTotals v-else :draft="compensation" />
                <AppButton
                    variant="text"
                    size="small"
                    type="button"
                    class="ms-auto"
                    :disabled="saving"
                    @click="close"
                >
                    {{ $t('common.cancel') }}
                </AppButton>
                <AppButton
                    variant="flat"
                    color="primary"
                    size="small"
                    type="submit"
                    :loading="saving"
                    :disabled="!!problem"
                >
                    {{ $t('common.add') }}
                </AppButton>
            </div>
        </form>
        <ConfirmDialog ref="discardConfirm" />
    </dialog>
</template>

<script setup lang="ts">
// The applications page's Add. Nothing is written until Add is pressed, so a
// cancelled modal leaves no application and no listing behind.
//
// Pasting a url reads the listing in the background and fills every field it
// found that the user hasn't changed. "Read with AI" reads it again with the
// model's answer layered in, under the same rule. Changing the url, Add or
// closing cancels either.
import {
    computed,
    nextTick,
    onMounted,
    onScopeDispose,
    ref,
    useId,
    useTemplateRef,
    watch,
} from 'vue'

import CompensationEditor from './CompensationEditor.vue'
import CompensationTotals from './CompensationTotals.vue'
import JobListingFields from './JobListingFields.vue'
import OriginField from './OriginField.vue'
import SelectField from '../ui/SelectField.vue'
import TextField from '../ui/TextField.vue'
import IconInfo from '../../assets/icons/circle-info.svg?component'
import IconSparkles from '../../assets/icons/wand-magic-sparkles.svg?component'
import IconWarning from '../../assets/icons/triangle-exclamation.svg?component'
import {
    compensationDraftOf,
    compensationDraftProblem,
    compensationFromDraft,
} from '../../drafts/compensationDraft'
import {
    jobListingDraftOf,
    jobListingDraftProblem,
    jobListingFromDraft,
    type JobListingDraft,
} from '../../drafts/jobListingDraft'
import { useListingParse } from '../../composables/listingParse'
import { requestError } from '../../composables/request'
import { fromDateInputValue, toDateInputValue } from '../../drafts/statusDraft'
import { isAfterToday, startingStepDate } from '../../shared/applicationStats'
import { originFromText } from '../../shared/applicationTracker'
import { useNow } from '../../composables/now'
import { undoBatch } from '../../composables/undo'
import { findCompanyByName, newCompanyNamed } from '../../shared/companyName'
import { onPasted } from '../../composables/paste'
import { findByListingUrl, toSiteUrl } from '../../shared/externalLink'
import { isLinkedIn, type ParsedListing } from '../../shared/listingImport'
import { useApplicationStore } from '../../store/applications'
import { useCompanyStore } from '../../store/companies'
import { useJobSearchStore } from '../../store/jobSearches'
import { useUserStore } from '../../store/user'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import AppButton from '../ui/AppButton.vue'
import ConfirmDialog from '../ui/ConfirmDialog.vue'
import ProgressRing from '../ui/ProgressRing.vue'
import { useEscapeDiscard } from '../../composables/escapeDiscard'
import { ipcErrorMessage } from '../../composables/ipcError'
import { t } from '../../i18n'

// Names the dialog by its heading; useId since a page can mount more than one.
const titleId = useId()

const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ created: [trackerId: string]; import: [] }>()

const applicationStore = useApplicationStore()
const companyStore = useCompanyStore()
const userStore = useUserStore()
const deviceStore = useDeviceSettingsStore()
const jobSearchStore = useJobSearchStore()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')

// Keys under exampleTitles, so the placeholder reads in the UI language
const EXAMPLE_TITLES = [
    'softwareEngineer',
    'registeredNurse',
    'productManager',
    'dataAnalyst',
    'lineCook',
    'electrician',
    'marketingCoordinator',
    'accountExecutive',
    'dentalHygienist',
    'warehouseAssociate',
    'graphicDesigner',
    'highSchoolMathTeacher',
    'customerSuccessManager',
    'pharmacyTechnician',
    'uxResearcher',
    'truckDriver',
    'financialAnalyst',
    'barista',
    'mechanicalEngineer',
    'hrGeneralist',
    'paralegal',
    'physicalTherapist',
    'devopsEngineer',
    'executiveAssistant',
    'storeManager',
    'welder',
    'socialMediaManager',
    'veterinaryTechnician',
    'projectManager',
    'copywriter',
    'machineLearningEngineer',
    'medicalAssistant',
    'bookkeeper',
    'carpenter',
    'recruiter',
    'parkRanger',
] as const
const pickTitle = () =>
    t(
        `application.newApplicationModal.exampleTitles.${EXAMPLE_TITLES[Math.floor(Math.random() * EXAMPLE_TITLES.length)]}`,
    )

const listing = ref(jobListingDraftOf(null))
const titlePlaceholder = ref(pickTitle())
/** Typed or filled into the company picker but not picked; created on Add. */
const companyName = ref('')
const compensation = ref(compensationDraftOf(null, userStore.user?.currency))
const origin = ref('')
const startOptions = computed(() => [
    { value: 'saved', label: t('application.newApplicationModal.saved') },
    { value: 'applied', label: t('application.newApplicationModal.applied') },
])
const startKind = ref('saved')
const startDay = ref(toDateInputValue(new Date()))
// Ticking, so a date refused at 23:55 is allowed once that day arrives.
const now = useNow()
const today = computed(() => toDateInputValue(now.value))
const startProblem = computed(() => {
    const day = fromDateInputValue(startDay.value)
    if (!day) return t('application.newApplicationModal.dateRequired')
    return isAfterToday(day, now.value) ? t('application.newApplicationModal.dateInFuture') : null
})
// The footer shows this one; startProblem already shows under the date field.
const listingProblem = computed(
    () => jobListingDraftProblem(listing.value) ?? compensationDraftProblem(compensation.value),
)
const problem = computed(() => listingProblem.value ?? startProblem.value)
const saving = ref(false)
const error = ref<string | undefined>(undefined)

const {
    state: page,
    listing: parsedListing,
    load: loadPage,
    cancel: cancelPage,
    reset: resetPage,
} = useListingParse()
// The url the current or last fetch was for.
let fetchedUrl: string | null = null
const pageLoading = computed(() => page.value.status === 'loading')
const pageError = computed(() => requestError(page.value))
/** The request in flight, or the last one, used the AI. */
const usedAi = computed(() => page.value.status !== 'idle' && page.value.tag === 'ai')
/** The read stopped at a redirect to LinkedIn, which only main can see coming. */
const ledToLinkedIn = computed(() => pageError.value === t('errors.listing.parseListing.linkedIn'))
// Kept through a retry, so the form below doesn't jump up and back down when it fails again.
const showPageError = computed(
    () =>
        !usedAi.value &&
        !ledToLinkedIn.value &&
        (page.value.status === 'failed' ||
            (page.value.status === 'loading' && page.value.tag === 'retry')),
)
/** The url field's spinner is for the plain read; the AI button has its own. */
const urlLoading = computed(() => pageLoading.value && !usedAi.value)
const aiLoading = computed(() => pageLoading.value && usedAi.value)
/** Seconds since the AI read in flight started. */
const aiElapsed = ref(0)
let aiTimer: ReturnType<typeof setInterval> | undefined
watch(aiLoading, (loading) => {
    clearInterval(aiTimer)
    aiElapsed.value = 0
    if (loading) aiTimer = setInterval(() => aiElapsed.value++, 1000)
})
onScopeDispose(() => clearInterval(aiTimer))
const aiElapsedText = computed(
    () => `${Math.floor(aiElapsed.value / 60)}:${String(aiElapsed.value % 60).padStart(2, '0')}`,
)
// A changed url resets both, so this is always about the url in the field.
const canReadWithAi = computed(
    () => deviceStore.aiEnabled && (!!parsedListing.value || usedAi.value),
)
// What the last autofill wrote. A field still holding it (or empty) takes the
// next fill; one the user has changed since is left alone.
const FILLED_FIELDS = [
    'jobTitle',
    'description',
    'datePosted',
    'employmentType',
    'engagementType',
    'workplaceType',
    'onsiteDaysPerWeek',
    'location',
    'travelPercent',
    'seniority',
] as const satisfies (keyof JobListingDraft)[]
type FilledField = (typeof FILLED_FIELDS)[number]

const emptyFill = () => ({
    fields: {} as Partial<Record<FilledField, string>>,
    companyName: '',
    companyId: null as string | null,
    /** The site of the filled company name, saved if that name makes a new company. */
    companyUrl: null as string | null,
    /** Serialized, since the draft is compared by what it would save. */
    compensation: 'null',
    skills: '[]',
})
let filled = emptyFill()

/** The parsed listing as the draft would hold it. */
function parsedFields(parsed: ParsedListing): Record<FilledField, string> {
    return {
        jobTitle: parsed.jobTitle ?? '',
        description: parsed.description ?? '',
        datePosted: parsed.datePosted ? toDateInputValue(parsed.datePosted) : '',
        employmentType: parsed.employmentType ?? '',
        engagementType: parsed.engagementType ?? '',
        workplaceType: parsed.workplaceType ?? '',
        onsiteDaysPerWeek: parsed.onsiteDaysPerWeek?.toString() ?? '',
        location: parsed.location ?? '',
        travelPercent: parsed.travelPercent?.toString() ?? '',
        seniority: parsed.seniority ?? '',
    }
}

const compensationValue = () => JSON.stringify(compensationFromDraft(compensation.value))

const onLinkedIn = computed(() => {
    const url = toSiteUrl(listing.value.jobListingUrl)
    return !!url && isLinkedIn(url)
})

function readUrl() {
    const value = listing.value.jobListingUrl.trim()
    if (!toSiteUrl(value) || onLinkedIn.value) return
    if (value === fetchedUrl && (pageLoading.value || parsedListing.value)) return
    fetchedUrl = value
    void loadPage(value)
}

const onUrlPaste = onPasted(readUrl)

/** An application already holding the url in the field, the current search's first. */
const duplicate = computed(() =>
    findByListingUrl(
        applicationStore.applicationTrackers,
        listing.value.jobListingUrl,
        jobSearchStore.activeJobSearchId,
    ),
)

/** The warning as it was when Add was clicked, or the application just made would be taken for the
 *  duplicate while the modal fades out. */
const heldWarning = ref<string | null>()

const duplicateWarning = computed(() => {
    if (heldWarning.value !== undefined) return heldWarning.value
    const tracker = duplicate.value
    if (!tracker) return null
    const { jobTitle, company } = tracker.jobListing
    const what = company
        ? t('application.newApplicationModal.jobAtCompany', {
              title: jobTitle,
              company: company.name,
          })
        : jobTitle
    const search = jobSearchStore.jobSearchById.get(tracker.jobSearchId)
    // Naming the search only when it isn't the one being added to.
    if (search && tracker.jobSearchId !== jobSearchStore.activeJobSearchId)
        return t('application.newApplicationModal.duplicateIn', { search: search.name, what })
    return t('application.newApplicationModal.duplicate', { what })
})

watch(
    () => listing.value.jobListingUrl,
    (value) => {
        if (value.trim() !== fetchedUrl) {
            resetPage()
            fetchedUrl = null
        }
    },
)

function readWithAi() {
    if (!fetchedUrl) return
    void loadPage(fetchedUrl, 'ai')
}

function retryPage() {
    if (!fetchedUrl) return
    void loadPage(fetchedUrl, 'retry')
}

function autofill(parsed: ParsedListing) {
    const draft = listing.value
    const found = parsedFields(parsed)
    for (const field of FILLED_FIELDS) {
        const current = String(draft[field]).trim()
        if (found[field] && (!current || current === filled.fields[field])) {
            draft[field] = filled.fields[field] = found[field]
        }
    }

    const companyUntouched =
        draft.companyId === null
            ? !companyName.value.trim() || companyName.value === filled.companyName
            : draft.companyId === filled.companyId
    if (parsed.companyName && companyUntouched) {
        // An existing company is picked; a new name waits in the box for the
        // user to accept or search past.
        const match = findCompanyByName(companyStore.companies, parsed.companyName)
        draft.companyId = filled.companyId = match?.id ?? null
        companyName.value = filled.companyName = match ? '' : parsed.companyName
        filled.companyUrl = match ? null : parsed.companyUrl
        if (filled.companyUrl) void previewLogo(filled.companyName, filled.companyUrl)
    }

    const payUntouched = ['null', filled.compensation].includes(compensationValue())
    if (parsed.compensation && payUntouched) {
        compensation.value = compensationDraftOf(parsed.compensation)
        filled.compensation = compensationValue()
    }

    const skillsUntouched = ['[]', filled.skills].includes(JSON.stringify(draft.skills))
    if (parsed.skills && skillsUntouched) {
        draft.skills = parsed.skills.map((s) => ({ ...s }))
        filled.skills = JSON.stringify(draft.skills)
    }
}

watch(parsedListing, (listing) => {
    if (listing) autofill(listing)
})

/** The read site's icon, for the name it was read with, until Add makes that company. */
const logoPreview = ref<{ name: string; url: string; src: string } | null>(null)
// Gone once the name is retyped or a company picked, like the site it came from (APPS-ADD-23).
const companyLogo = computed(() =>
    logoPreview.value &&
    !listing.value.companyId &&
    companyName.value.trim() === logoPreview.value.name.trim()
        ? logoPreview.value.src
        : null,
)

async function previewLogo(name: string, url: string) {
    if (logoPreview.value?.url === url && logoPreview.value.name === name) return
    logoPreview.value = null
    let src: string | null
    try {
        src = await window.api.previewCompanyLogo(url)
    } catch {
        return // The name alone is fine; Add looks the logo up again.
    }
    // A later read, or a reset, may have moved on to another site.
    if (src && filled.companyUrl === url) logoPreview.value = { name, url, src }
}

function reset() {
    resetPage()
    logoPreview.value = null
    fetchedUrl = null
    listing.value = jobListingDraftOf(null)
    companyName.value = ''
    compensation.value = compensationDraftOf(null, userStore.user?.currency)
    origin.value = ''
    startKind.value = 'saved'
    startDay.value = toDateInputValue(new Date())
    filled = emptyFill()
    titlePlaceholder.value = pickTitle()
    error.value = undefined
    heldWarning.value = undefined
    saving.value = false
}

function close() {
    dialog.value?.close() // the @close handler is what clears `open`
}

function onClose() {
    open.value = false
    cancelPage()
}

/** Everything Add would write, serialized to tell a typed form from the blank one it opened on. */
const formState = () =>
    JSON.stringify([
        listing.value,
        companyName.value,
        compensation.value,
        origin.value,
        startKind.value,
        startDay.value,
    ])
let openedForm = ''
const { onKeydown, onCancel } = useEscapeDiscard({
    dirty: () => formState() !== openedForm,
    busy: () => saving.value,
})

/** Closes this modal; the page opens the import dialog. */
function switchToImport() {
    close()
    emit('import')
}

async function show() {
    reset()
    openedForm = formState()
    dialog.value?.showModal()
    // Ready for a paste, the usual way an application starts.
    await nextTick()
    dialog.value?.querySelector<HTMLInputElement>('#new-application-url')?.focus()
}

watch(open, (isOpen) => {
    if (isOpen) void show()
    else if (dialog.value?.open) dialog.value.close()
})
// The applications page mounts this when it is first opened, which the watch doesn't see.
onMounted(() => {
    if (open.value) void show()
})

async function submit() {
    if (saving.value || problem.value) return

    cancelPage()
    const draft = listing.value
    const startedAt = startingStepDate(fromDateInputValue(startDay.value)!)
    const start = {
        savedAt: startedAt,
        applied: startKind.value === 'applied' ? { eventDate: startedAt } : null,
    }
    heldWarning.value = duplicateWarning.value
    saving.value = true
    error.value = undefined
    const newName = companyName.value.trim()
    // A name typed but not picked still finds the company it names.
    const companyId =
        draft.companyId ??
        (newName ? (findCompanyByName(companyStore.companies, newName)?.id ?? null) : null)
    // A name the user retyped may be another company.
    const createdUrl = newName === filled.companyName.trim() ? filled.companyUrl : null
    const newCompany = !companyId && newName ? newCompanyNamed(newName, createdUrl) : null
    try {
        // One undo for the application and the company made with it.
        const id = await undoBatch((record) =>
            applicationStore.createApplication(
                {
                    ...jobListingFromDraft(draft),
                    companyId,
                    compensationId: null,
                },
                compensationFromDraft(compensation.value),
                { ...start, newCompany, origin: originFromText(origin.value) },
                record,
            ),
        )
        close()
        emit('created', id)
    } catch (err) {
        heldWarning.value = undefined
        error.value = ipcErrorMessage(err)
    } finally {
        saving.value = false
    }
}
</script>
