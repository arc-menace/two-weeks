<template>
    <div class="flex h-full min-h-0 flex-col">
        <template v-if="applicationTracker">
            <!-- Outside the scroll box, so the title and actions stay put. -->
            <!-- A container, so the header reacts to the pane's width, not the window's. -->
            <header
                class="border-line @container flex-none border-0 border-b-[1px] border-solid py-2 pe-4 ps-4"
            >
                <!-- Narrow panes stack the actions under the title so the title keeps room;
                     wide ones fold the second row back into the first via display: contents. -->
                <div class="flex flex-col gap-1 @2xl:flex-row @2xl:items-center @2xl:gap-2">
                    <div
                        class="flex min-w-0 items-center gap-2"
                        :class="{ '@2xl:flex-1': editingTitle && draft }"
                    >
                        <template v-if="editingTitle && draft">
                            <TextField
                                id="job-title"
                                v-model="draft.jobTitle"
                                :aria-label="$t('application.trackerDetails.jobTitle')"
                                :placeholder="$t('application.trackerDetails.jobTitle')"
                                class="min-w-0 flex-1"
                                :error="
                                    draft.jobTitle.trim()
                                        ? undefined
                                        : $t('application.trackerDetails.jobTitleRequired')
                                "
                                @keydown.enter.prevent="editingTitle = false"
                            />
                            <AppButton color="primary" size="small" @click="editingTitle = false">
                                {{ $t('common.done') }}
                            </AppButton>
                        </template>
                        <template v-else>
                            <FavoriteToggle :tracker="applicationTracker" />
                            <h1 class="min-w-0 truncate text-xl font-semibold" :title="heading">
                                {{ heading }}
                            </h1>
                            <AppButton
                                v-if="draft"
                                icon
                                variant="text"
                                size="small"
                                :aria-label="$t('application.trackerDetails.editJobTitle')"
                                :title="$t('application.trackerDetails.editJobTitle')"
                                @click="editTitle"
                            >
                                <IconPen class="h-3.5 w-3.5" aria-hidden="true" />
                            </AppButton>
                        </template>
                    </div>

                    <div class="flex items-center gap-2 @2xl:contents">
                        <a
                            v-if="listingHref && !(editingTitle && draft)"
                            :href="listingHref"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="text-brand-600 flex shrink-0 items-center gap-1.5 text-sm no-underline hover:underline"
                        >
                            {{ $t('application.trackerDetails.viewListing') }}
                            <IconExternal class="h-3 w-3" aria-hidden="true" />
                        </a>

                        <div class="ms-auto flex shrink-0 items-center gap-2">
                            <template v-if="draft">
                                <AppButton
                                    variant="tonal"
                                    size="small"
                                    :disabled="!dirty || saving"
                                    @click="discard"
                                >
                                    {{ $t('application.trackerDetails.revert') }}
                                </AppButton>
                                <AppButton
                                    color="primary"
                                    size="small"
                                    :loading="saving"
                                    :disabled="!canSave"
                                    @click="save"
                                >
                                    {{ $t('common.save') }}
                                </AppButton>
                            </template>
                            <ConfirmButton
                                class="tw-delete"
                                :label="$t('common.delete')"
                                :prompt="$t('application.trackerDetails.deletePrompt')"
                                :busy="deleting"
                                @confirm="remove"
                            >
                                <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                            </ConfirmButton>
                            <!-- The board's modal puts its close button here. -->
                            <slot name="header-end" />
                        </div>
                    </div>
                </div>
                <ChangedOutsideBar v-if="changedOutside" class="mt-2" @reload="resetDraft" />
                <p v-if="saveError" role="alert" class="text-danger mt-2 text-sm">
                    {{ saveError }}
                </p>
                <p v-if="deleteError" role="alert" class="text-danger mt-2 text-sm">
                    {{ deleteError }}
                </p>
            </header>

            <!-- Padding inside the scroll box so focus rings have room on the left and
                 inputs don't touch the scrollbar on the right. One column, or two
                 once the pane is wide enough for a side column. Below that the
                 wrappers are display: contents, so the sections interleave by order. -->
            <div class="@container min-h-0 flex-1 overflow-y-auto pt-4 pe-5 pb-6 ps-4">
                <div
                    class="grid gap-6 @5xl:grid-cols-[minmax(0,1fr)_22rem] @5xl:gap-x-8"
                    :class="{ 'max-w-6xl': !fill }"
                >
                    <template v-if="draft">
                        <PaneSection
                            v-if="editingDetails"
                            :title="$t('application.trackerDetails.details')"
                            class="max-w-4xl min-w-0 @5xl:col-span-2"
                        >
                            <template #actions>
                                <AppButton
                                    color="primary"
                                    size="small"
                                    :disabled="!!problem"
                                    :title="problem ?? undefined"
                                    @click="editingDetails = false"
                                >
                                    {{ $t('common.done') }}
                                </AppButton>
                            </template>
                            <form class="flex flex-col gap-6" @submit.prevent="save">
                                <JobListingFields
                                    id="job"
                                    v-model="draft"
                                    hide-title
                                    hide-description
                                >
                                    <template #origin>
                                        <OriginField id="job-origin" v-model="originDraft" />
                                    </template>
                                    <template #pay>
                                        <CompensationEditor id="job-pay" v-model="payDraft" />
                                    </template>
                                </JobListingFields>
                            </form>
                        </PaneSection>
                        <ApplicationOverview
                            v-else
                            class="min-w-0 @5xl:col-span-2"
                            :tracker="applicationTracker"
                            :draft="draft"
                            :pay-draft="payDraft"
                            :origin="originDraft"
                            :company="company"
                            :hirer="hirer"
                            :now="now"
                            @edit="editingDetails = true"
                        />
                    </template>

                    <div class="contents @5xl:flex @5xl:min-w-0 @5xl:flex-col @5xl:gap-6">
                        <PaneSection
                            :title="$t('application.trackerDetails.timeline')"
                            class="order-1 min-w-0"
                        >
                            <ApplicationTimelineDetails
                                ref="timeline"
                                :tracker-id="applicationTracker.id"
                                :statuses="applicationTracker.statuses"
                                :listing-pay="applicationTracker.jobListing.compensation"
                                :now="now"
                            />
                            <PayComparison
                                class="mt-4 max-w-[40rem]"
                                :tracker="applicationTracker"
                                :now="now"
                            />
                        </PaneSection>

                        <MarkdownField
                            v-if="draft && descriptionReady"
                            id="job-description"
                            v-model="draft.description"
                            class="order-2 min-w-0"
                            :label="$t('application.trackerDetails.description')"
                            label-class="text-ink-soft text-sm font-medium"
                            :placeholder="$t('application.trackerDetails.descriptionPlaceholder')"
                            view-class="max-h-80 overflow-y-auto"
                            :rows="6"
                            :revision="draft"
                        />

                        <MarkdownField
                            v-if="draft"
                            id="application-notes"
                            v-model="notesDraft"
                            class="order-3 min-w-0"
                            :label="$t('application.trackerDetails.notes')"
                            label-class="text-ink-soft text-sm font-medium"
                            :placeholder="$t('application.trackerDetails.notesPlaceholder')"
                            :rows="4"
                            :revision="notesRevision"
                        />

                        <ProsConsSection
                            ref="prosCons"
                            class="order-6 min-w-0"
                            :tracker="applicationTracker"
                            :now="now"
                        />
                    </div>

                    <div class="contents @5xl:flex @5xl:min-w-0 @5xl:flex-col @5xl:gap-6">
                        <ApplicationContactsSection
                            class="order-4 min-w-0"
                            :tracker="applicationTracker"
                        />
                        <ApplicationDocumentsSection
                            class="order-5 min-w-0"
                            :tracker="applicationTracker"
                        />
                        <ApplicationQuestionsSection
                            ref="questions"
                            class="order-5 min-w-0"
                            :tracker="applicationTracker"
                        />
                    </div>
                </div>
            </div>
        </template>

        <h1 v-else class="p-4 text-xl font-semibold">
            {{ $t('application.trackerDetails.notFound') }}
        </h1>
    </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'

import ApplicationContactsSection from './ApplicationContactsSection.vue'
import ApplicationDocumentsSection from './ApplicationDocumentsSection.vue'
import ApplicationOverview from './ApplicationOverview.vue'
import ApplicationQuestionsSection from './ApplicationQuestionsSection.vue'
import ApplicationTimelineDetails from './ApplicationTimelineDetails.vue'
import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import FavoriteToggle from './FavoriteToggle.vue'
import CompensationEditor from './CompensationEditor.vue'
import JobListingFields from './JobListingFields.vue'
import OriginField from './OriginField.vue'
import MarkdownField from '../ui/MarkdownField.vue'
import PaneSection from '../ui/PaneSection.vue'
import PayComparison from './PayComparison.vue'
import ProsConsSection from './ProsConsSection.vue'
import TextField from '../ui/TextField.vue'
import IconExternal from '../../assets/icons/arrow-up-right-from-square.svg?component'
import IconPen from '../../assets/icons/pen-to-square.svg?component'
import IconTrash from '../../assets/icons/trash.svg?component'
import {
    compensationDraftOf,
    compensationDraftProblem,
    compensationFromDraft,
} from '../../drafts/compensationDraft'
import {
    jobListingDraftOf,
    jobListingDraftProblem,
    jobListingFromDraft,
    rebaseListingDraft,
    sameListingDraft,
    type JobListingDraft,
} from '../../drafts/jobListingDraft'
import { removeRowById } from '../../composables/deleteFocus'
import { ipcErrorMessage } from '../../composables/ipcError'
import { useListingDescription } from '../../composables/listingDescription'
import { useNow } from '../../composables/now'
import { t } from '../../i18n'
import { originFromText, originLabel } from '../../shared/applicationTracker'
import { toSiteUrl } from '../../shared/externalLink'
import { useApplicationStore } from '../../store/applications'
import { useCompanyStore } from '../../store/companies'
import AppButton from '../ui/AppButton.vue'
import { useUserStore } from '../../store/user'

const props = defineProps<{
    trackerId: string
    /** No cap on the sections' width, for the board's modal: its own width is the limit, and a
     *  capped grid left a gap down its right side. A pane caps it, so lines stay readable. */
    fill?: boolean
}>()

const applicationStore = useApplicationStore()
const companyStore = useCompanyStore()
const userStore = useUserStore()

// One clock for the page. Re-reading it per render would let two steps land on
// opposite sides of the same instant mid-interaction.
const now = useNow()

const applicationTracker = computed(() =>
    applicationStore.applicationTrackers.find((tr) => tr.id === props.trackerId),
)
const jobListing = computed(() => applicationTracker.value?.jobListing ?? null)

const companyById = (id: string | null) =>
    id === null ? null : (companyStore.companies.find((c) => c.id === id) ?? null)

// Read off the draft, so a pick shows in the overview before it is saved.
const company = computed(() => companyById(draft.value?.companyId ?? null))
const hirer = computed(() => companyById(draft.value?.hirerId ?? null))
const listingHref = computed(() => toSiteUrl(jobListing.value?.jobListingUrl ?? null)?.href)

// Off the draft too, so an unsaved title shows once its field closes.
const heading = computed(
    () =>
        (draft.value ?? jobListing.value)?.jobTitle?.trim() ||
        t('application.trackerDetails.untitled'),
)

const editingTitle = ref(false)

async function editTitle() {
    editingTitle.value = true
    await nextTick()
    document.getElementById('job-title')?.focus()
}

// --- Listing form -----------------------------------------------------------

// The editable fields, held apart from the store row so an in-progress edit is
// never a half-written listing. The stated pay is its own draft, saved with it.
const draft = ref<JobListingDraft | null>(null)
const payDraft = ref(compensationDraftOf(null, userStore.user?.currency))
const notesDraft = ref('')
const notesRevision = ref(0)
const originDraft = ref('')
const saving = ref(false)
const saveError = ref<string | null>(null)
/** The listing form is open in place of the overview. */
const editingDetails = ref(false)

// Tracker reads leave the description out, so its field waits for it to load.
const description = useListingDescription(() => jobListing.value?.id)
const descriptionReady = ref(false)

/** What the draft is compared against. */
const baseline = computed(() =>
    jobListing.value ? jobListingDraftOf(jobListing.value, description.value ?? null) : null,
)
const payValue = () => JSON.stringify(compensationFromDraft(payDraft.value))
const notesBaseline = computed(() => applicationTracker.value?.notes ?? '')
const originBaseline = computed(() => originLabel(applicationTracker.value?.origin ?? null))
const payBaseline = computed(() =>
    JSON.stringify(
        compensationFromDraft(
            compensationDraftOf(jobListing.value?.compensation ?? null, userStore.user?.currency),
        ),
    ),
)

// What the draft was built from, so a change made outside the window (the CLI)
// can be told apart from the user's own edits.
const listingStamp = computed(() => {
    const listing = jobListing.value
    if (!listing) return null
    const pay = listing.compensation
    const at = (row: { objectCreated: Date; objectUpdated: Date | null }) =>
        (row.objectUpdated ?? row.objectCreated).getTime()
    return `${at(listing)}:${pay ? `${pay.id}@${at(pay)}` : ''}:${originBaseline.value}:${notesBaseline.value}`
})
let draftStamp: string | null = null
let draftStart: {
    draft: JobListingDraft | null
    pay: string
    notes: string
    origin: string
} = {
    draft: null,
    pay: '',
    notes: '',
    origin: '',
}
const changedOutside = ref(false)

function resetDraft() {
    draft.value = baseline.value ? { ...baseline.value } : null
    payDraft.value = compensationDraftOf(
        jobListing.value?.compensation ?? null,
        userStore.user?.currency,
    )
    notesDraft.value = notesBaseline.value
    notesRevision.value++
    originDraft.value = originBaseline.value
    draftStamp = listingStamp.value
    draftStart = {
        draft: draft.value && { ...draft.value },
        pay: payValue(),
        notes: notesDraft.value,
        origin: originDraft.value,
    }
    changedOutside.value = false
    descriptionReady.value = description.value !== undefined
    saveError.value = null
    editingDetails.value = false
    editingTitle.value = false
}

// Keyed on the tracker and its listing's id: that covers the reuse case (this
// component stays mounted when the selection changes) and the first paint,
// where the store may still be loading and there is no row to build a draft
// from yet.
watch(() => `${props.trackerId}:${jobListing.value?.id ?? ''}`, resetDraft, { immediate: true })

// The description lands after the draft is built (so this follows the reset watch); its hidden field takes it in.
watch(description, (text) => {
    const start = draftStart.draft
    if (text === undefined || !draft.value || !start) return
    if (draft.value.description !== start.description) return
    draft.value.description = text ?? ''
    start.description = text ?? ''
    descriptionReady.value = true
})

// A save resets the draft itself before this runs, so only an outside change
// lands here. Untouched, the draft just follows it; edited, the user decides.
watch(listingStamp, (stamp) => {
    if (saving.value || stamp === draftStamp) return
    const start = draftStart.draft
    const edited =
        !draft.value ||
        !start ||
        !sameListingDraft(draft.value, start) ||
        payValue() !== draftStart.pay ||
        notesDraft.value !== draftStart.notes ||
        originDraft.value !== draftStart.origin
    if (edited) changedOutside.value = true
    else resetDraft()
})

const payDirty = computed(() => payValue() !== payBaseline.value)
const listingDirty = computed(() => {
    const base = baseline.value
    const edited = draft.value
    if (!base || !edited) return false
    return !sameListingDraft(edited, base) || payDirty.value
})
const notesDirty = computed(() => !!draft.value && notesDraft.value !== notesBaseline.value)
const originDirty = computed(
    () => !!draft.value && originDraft.value.trim() !== originBaseline.value,
)

// Their forms write on their own Save; these count an open, changed one as an edit too.
const timeline = useTemplateRef<InstanceType<typeof ApplicationTimelineDetails>>('timeline')
const prosCons = useTemplateRef<InstanceType<typeof ProsConsSection>>('prosCons')
const questions = useTemplateRef<InstanceType<typeof ApplicationQuestionsSection>>('questions')
const sections = () => [timeline.value, prosCons.value, questions.value].filter((s) => !!s)
const sectionsDirty = computed(() => sections().some((s) => s.dirty))

const dirty = computed(
    () => listingDirty.value || notesDirty.value || originDirty.value || sectionsDirty.value,
)

const problem = computed(() =>
    draft.value
        ? (jobListingDraftProblem(draft.value) ?? compensationDraftProblem(payDraft.value))
        : null,
)
const canSave = computed(() => dirty.value && !problem.value)

/** Resolves to whether the save went through, so a caller leaving the
 *  application knows whether it may. */
async function save(): Promise<boolean> {
    const edited = draft.value
    if (!edited || saving.value) return false
    // Reachable from the leave prompt, which has no disabled Save to explain itself.
    if (!canSave.value) {
        if (problem.value) saveError.value = problem.value
        return false
    }

    saving.value = true
    saveError.value = null
    try {
        const current = jobListing.value
        const tracker = applicationTracker.value
        if (!current || !tracker) return false
        if (listingDirty.value) {
            // Only what the user changed, so a change made outside to the rest survives.
            const start = draftStart.draft
            const base = baseline.value
            const { description: text, ...payload } = jobListingFromDraft(
                start && base ? rebaseListingDraft(edited, start, base) : edited,
            )
            // Sent only when edited, so a description that never loaded is left alone.
            const descriptionEdited = edited.description !== (start?.description ?? '')
            const payEdited = payValue() !== draftStart.pay
            await applicationStore.updateJobListing(
                {
                    ...current,
                    ...payload,
                    ...(descriptionEdited && { description: text }),
                    company: companyById(payload.companyId),
                    hirer: companyById(payload.hirerId),
                },
                payEdited ? compensationFromDraft(payDraft.value) : undefined,
            )
        }
        const notesEdited = notesDirty.value && notesDraft.value !== draftStart.notes
        const originEdited = originDirty.value && originDraft.value !== draftStart.origin
        if (notesEdited || originEdited) {
            const notes = notesDraft.value.trim() ? notesDraft.value : null
            await applicationStore.updateApplicationTracker({
                ...tracker,
                ...(notesEdited && { notes }),
                ...(originEdited && { origin: originFromText(originDraft.value) }),
            })
        }
        resetDraft()
        for (const section of sections()) {
            if (!(await section.save())) return false
        }
        return true
    } catch (err) {
        saveError.value = ipcErrorMessage(err)
        return false
    } finally {
        saving.value = false
    }
}

function discard() {
    resetDraft()
    for (const section of sections()) section.discard()
}

// --- Delete -----------------------------------------------------------------

const deleting = ref(false)
const deleteError = ref<string | null>(null)

// Focus goes to the next card in the page's list or board, as the tab or modal and this pane go with the application.
function remove() {
    const list = document.querySelector('[data-focus-list="applications"]')
    return removeRowById(list, props.trackerId, async () => {
        deleting.value = true
        deleteError.value = null
        try {
            await applicationStore.deleteApplicationTracker(props.trackerId)
            return true
        } catch (err) {
            deleteError.value = ipcErrorMessage(err)
            return false
        } finally {
            deleting.value = false
        }
    })
}

watch(
    () => props.trackerId,
    () => (deleteError.value = null),
)

defineExpose({ dirty, save, discard })
</script>

<style scoped>
.tw-delete :deep(.tw-btn:not(:disabled):hover) {
    color: var(--color-danger);
}
</style>
