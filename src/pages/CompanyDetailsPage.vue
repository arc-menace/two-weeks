<template>
    <div class="flex h-full min-h-0 w-full flex-col p-page-gap" data-tour="company-page">
        <AppButton variant="text" class="mb-4 self-start px-0" @click="router.push('/companies')">
            {{ $t('pages.companyDetails.back') }}
        </AppButton>

        <CompanyDetailsLayout v-if="company && draft">
            <template #header>
                <div class="flex items-stretch gap-4">
                    <!-- The logo is the edit control: a pencil on hover or focus, a spinner while it is looked up. -->
                    <button
                        type="button"
                        class="group relative shrink-0 cursor-pointer rounded-lg border-0 bg-transparent p-0"
                        :aria-label="$t('pages.companyDetails.editLogo')"
                        :title="$t('pages.companyDetails.editLogo')"
                        :aria-busy="logoLooking || undefined"
                        @click="logoDialog?.open()"
                    >
                        <CompanyLogo
                            :company="company"
                            :size="72"
                            class="transition-opacity group-hover:opacity-40 group-focus-visible:opacity-40"
                            :class="{ 'opacity-40': logoLooking }"
                        />
                        <span
                            class="pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                            :class="logoLooking ? 'opacity-100' : 'opacity-0'"
                            aria-hidden="true"
                        >
                            <ProgressRing v-if="logoLooking" :size="24" />
                            <IconPen v-else class="h-6 w-6 text-ink" />
                        </span>
                    </button>

                    <!-- Name on top, actions along the logo's bottom edge. Outside the form, so
                         Save stays in reach while the page scrolls. -->
                    <div class="flex min-w-0 flex-1 flex-col justify-between gap-2">
                        <h1 class="min-w-0 truncate text-xl font-semibold">
                            {{ company.name }}
                        </h1>
                        <div class="flex flex-wrap items-center gap-2">
                            <AppButton
                                variant="flat"
                                color="primary"
                                size="small"
                                type="submit"
                                form="company-form"
                                :loading="saving"
                                :disabled="!dirty || !draft.name.trim() || !!ratingProblem"
                            >
                                {{ $t('common.save') }}
                            </AppButton>
                            <AppButton
                                variant="tonal"
                                size="small"
                                type="button"
                                :disabled="!dirty || saving"
                                @click="resetDraft"
                            >
                                {{ $t('pages.companyDetails.revert') }}
                            </AppButton>
                            <AppButton
                                icon
                                variant="text"
                                size="small"
                                color="error"
                                :aria-label="$t('pages.companyDetails.deleteCompany')"
                                :title="$t('pages.companyDetails.deleteCompany')"
                                @click="deleteDialog?.open(company)"
                            >
                                <IconTrash class="h-4 w-4" aria-hidden="true" />
                            </AppButton>
                            <span v-if="saveError" role="alert" class="text-danger text-sm">{{
                                saveError
                            }}</span>
                        </div>
                    </div>
                </div>
            </template>

            <template #details>
                <form id="company-form" class="flex max-w-xl flex-col gap-4" @submit.prevent="save">
                    <ChangedOutsideBar v-if="changedOutside" @reload="resetDraft" />
                    <TextField
                        id="company-name"
                        v-model="draft.name"
                        :label="$t('pages.companyDetails.name')"
                    />
                    <TextField
                        id="company-url"
                        v-model="draft.url"
                        :label="$t('pages.companyDetails.website')"
                        :placeholder="$t('pages.companyDetails.websitePlaceholder')"
                    >
                        <template #trailing>
                            <a
                                v-if="siteHref"
                                :href="siteHref"
                                target="_blank"
                                rel="noopener noreferrer"
                                class="text-brand-600 flex-none text-sm no-underline hover:underline"
                            >
                                {{ $t('common.open') }}
                            </a>
                        </template>
                    </TextField>
                    <TextField
                        id="company-phone"
                        v-model="draft.phone"
                        type="tel"
                        :label="$t('pages.companyDetails.phone')"
                    />
                    <div class="flex items-start gap-4">
                        <div class="flex flex-none flex-col gap-1">
                            <TextField
                                id="company-rating"
                                v-model="draft.reviewsRating"
                                :label="$t('pages.companyDetails.rating')"
                                input-class="w-24"
                                placeholder="3.8"
                                :suffix="$t('pages.companyDetails.ratingSuffix')"
                                :error="ratingProblem ?? undefined"
                            />
                            <span v-if="ratingChecked" class="text-ink-faint text-xs">
                                {{ ratingChecked }}
                            </span>
                        </div>
                        <TextField
                            id="company-reviews-url"
                            v-model="draft.reviewsUrl"
                            class="min-w-0 flex-1"
                            :label="$t('pages.companyDetails.reviews')"
                            :placeholder="$t('pages.companyDetails.reviewsPlaceholder')"
                        >
                            <template #trailing>
                                <a
                                    v-if="reviewsHref"
                                    :href="reviewsHref"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    class="text-brand-600 flex-none text-sm no-underline hover:underline"
                                >
                                    {{ $t('common.open') }}
                                </a>
                            </template>
                        </TextField>
                    </div>

                    <MarkdownField
                        id="company-description"
                        v-model="draft.description"
                        :label="$t('pages.companyDetails.notes')"
                        label-class="text-sm font-medium"
                        :placeholder="$t('pages.companyDetails.notesPlaceholder')"
                        :rows="5"
                        :revision="draftRevision"
                    />
                </form>

                <section class="mt-8 max-w-5xl">
                    <h2 class="text-ink-soft text-sm font-medium">
                        {{ $t('pages.companyDetails.applications') }}
                    </h2>
                    <p v-if="applicationGroups.length === 0" class="mt-2 text-sm text-ink-soft">
                        {{ $t('pages.companyDetails.noneYet') }}
                    </p>
                    <div v-for="group in applicationGroups" :key="group.search.id" class="mt-3">
                        <h3
                            v-if="showGroupHeadings"
                            class="text-ink-faint mb-2 text-xs font-medium"
                        >
                            {{ group.search.name }}
                        </h3>
                        <div class="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4">
                            <ApplicationSummaryCard
                                v-for="tracker in group.trackers"
                                :key="tracker.id"
                                :application-tracker="tracker"
                                :now="now"
                                :heading-level="showGroupHeadings ? 4 : 3"
                                @select="openApplication"
                            />
                        </div>
                    </div>
                </section>

                <CompanyLocations class="mt-8 max-w-xl" :company="company" />
                <CompanyContacts class="mt-8 max-w-xl" :company="company" />
            </template>

            <template #profile>
                <CompanyResearchStatus
                    v-if="researchStore.supported"
                    class="mb-6"
                    :company="company"
                    :blocked="dirty"
                    @review="reviewModal?.open($event)"
                />
                <CompanyProfile
                    :company="company"
                    :loading="profileLoading"
                    :error="profileError"
                    @refresh="lookUpProfile"
                />
            </template>
        </CompanyDetailsLayout>

        <h1 v-else class="text-xl font-semibold">{{ $t('pages.companyDetails.notFound') }}</h1>

        <CompanyLogoDialog v-if="company" ref="logoDialog" :company="company" />
        <DeleteCompanyDialog ref="deleteDialog" @deleted="onDeleted" />
        <ResearchReviewModal ref="reviewModal" @saved="resetDraft" />
        <UnsavedChangesDialog ref="unsaved" />
    </div>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'

import ApplicationSummaryCard from '../components/application/ApplicationSummaryCard.vue'
import CompanyContacts from '../components/company/CompanyContacts.vue'
import CompanyLocations from '../components/company/CompanyLocations.vue'
import CompanyDetailsLayout from '../components/company/CompanyDetailsLayout.vue'
import CompanyLogo from '../components/company/CompanyLogo.vue'
import CompanyLogoDialog from '../components/company/CompanyLogoDialog.vue'
import CompanyProfile from '../components/company/CompanyProfile.vue'
import CompanyResearchStatus from '../components/company/CompanyResearchStatus.vue'
import DeleteCompanyDialog from '../components/company/DeleteCompanyDialog.vue'
import ResearchReviewModal from '../components/company/ResearchReviewModal.vue'
import ChangedOutsideBar from '../components/ui/ChangedOutsideBar.vue'
import ProgressRing from '../components/ui/ProgressRing.vue'
import MarkdownField from '../components/ui/MarkdownField.vue'
import TextField from '../components/ui/TextField.vue'
import UnsavedChangesDialog from '../components/ui/UnsavedChangesDialog.vue'
import IconPen from '../assets/icons/pen.svg?component'
import IconTrash from '../assets/icons/trash.svg?component'
import { ipcErrorMessage } from '../composables/ipcError'
import { useOutsideChange } from '../composables/outsideChange'
import { useNow } from '../composables/now'
import { trackUnsavedEdit, useUnsavedEditsGuard } from '../composables/unsavedEdits'
import { showIfNotOpened } from '../composables/failureNotice'
import { formatDate, t } from '../i18n'
import { recordUndo, type UndoEntry } from '../composables/undo'
import { companyLogoNeedsLookup } from '../shared/companyLogo'
import { formatRating, readRating } from '../shared/companyRating'
import { companyProfileNeedsLookup } from '../shared/companyProfile'
import { toSiteUrl } from '../shared/externalLink'
import { formatPhone } from '../shared/phone'
import { sortJobSearches } from '../shared/jobSearch'
import { useJobSearchStore } from '../store/jobSearches'
import { useApplicationStore } from '../store/applications'
import { useCompanyStore } from '../store/companies'
import { useResearchStore } from '../store/research'
import { useTabStore } from '../store/tabs'
import AppButton from '../components/ui/AppButton.vue'

const route = useRoute()
const router = useRouter()
const jobSearchStore = useJobSearchStore()
const applicationStore = useApplicationStore()
const companyStore = useCompanyStore()
const tabStore = useTabStore()
const researchStore = useResearchStore()

const company = computed(() => companyStore.companies.find((c) => c.id === route.params.id))

const now = useNow()

/** Every search's applications here, as the company or the agency that listed it.
 *  The active search first, then the sidebar menu's order; newest first in each. */
const applicationGroups = computed(() => {
    const id = company.value?.id
    if (!id) return []
    const here = applicationStore.applicationTrackers
        .filter((t) => t.jobListing.company?.id === id || t.jobListing.hirer?.id === id)
        .sort((a, b) => b.objectCreated.getTime() - a.objectCreated.getTime())
    const active = jobSearchStore.activeJobSearchId
    return sortJobSearches(jobSearchStore.jobSearches)
        .sort((a, b) => Number(b.id === active) - Number(a.id === active))
        .map((search) => ({
            search,
            trackers: here.filter((t) => t.jobSearchId === search.id),
        }))
        .filter((group) => group.trackers.length > 0)
})

// One rule for the group headings and the cards' level beneath them, so the heading list can't break.
const showGroupHeadings = computed(() => applicationGroups.value.length > 1)

const logoDialog = useTemplateRef<InstanceType<typeof CompanyLogoDialog>>('logoDialog')
const deleteDialog = useTemplateRef<InstanceType<typeof DeleteCompanyDialog>>('deleteDialog')
const reviewModal = useTemplateRef<InstanceType<typeof ResearchReviewModal>>('reviewModal')

// Recorded on the grid's history, since that is where the company comes back.
async function onDeleted(undo: UndoEntry | null) {
    await router.push('/companies')
    if (undo) recordUndo(undo)
}

async function openApplication(trackerId: string, pin: boolean) {
    // First, so staying here opens no tab and switches no search.
    if (!(await confirmLeave())) return
    showIfNotOpened(
        tabStore
            .revealApplicationTracker(trackerId, pin, true)
            .then(() => router.push('/applications')),
    )
}

// The editable fields, held apart from the store row so an in-progress edit is
// never a half-written company. Empty strings rather than nulls, because that
// is what an <input> round-trips; toNullable() puts the nulls back on save.
type Draft = {
    name: string
    url: string
    phone: string
    description: string
    reviewsUrl: string
    reviewsRating: string
}
const draft = ref<Draft | null>(null)
const saving = ref(false)
const saveError = ref<string | null>(null)

function draftOf(): Draft | null {
    const current = company.value
    if (!current) return null
    return {
        name: current.name,
        url: current.url ?? '',
        phone: current.phone ?? '',
        description: current.description ?? '',
        reviewsUrl: current.reviewsUrl ?? '',
        reviewsRating: ratingText(current.reviewsRating),
    }
}

const ratingText = (tenths: number | null) => (tenths === null ? '' : formatRating(tenths))

// Bumped per new draft, so the notes show rendered again.
const draftRevision = ref(0)

// A change from outside (the CLI, a profile lookup) follows into an untouched draft.
const outside = useOutsideChange({ draft, current: draftOf, saving: () => saving.value })
const { changedOutside } = outside

function resetDraft() {
    draft.value = draftOf()
    if (draft.value) outside.opened(draft.value)
    else outside.closed()
    draftRevision.value++
    saveError.value = null
}

// Keyed on the company's id rather than the route's: that covers both the
// reuse case (this component stays mounted when the route moves from one
// company to another) and the first paint, where the store may still be
// loading and there is no row to build a draft from yet.
watch(() => company.value?.id, resetDraft, { immediate: true })

const dirty = computed(() => {
    const current = company.value
    const edited = draft.value
    if (!current || !edited) return false
    return (
        edited.name !== current.name ||
        edited.url !== (current.url ?? '') ||
        edited.phone !== (current.phone ?? '') ||
        edited.description !== (current.description ?? '') ||
        edited.reviewsUrl !== (current.reviewsUrl ?? '') ||
        readRating(edited.reviewsRating) !== current.reviewsRating
    )
})

const ratingProblem = computed(() =>
    Number.isNaN(readRating(draft.value?.reviewsRating ?? ''))
        ? t('pages.companyDetails.ratingProblem')
        : null,
)

// Off the draft, so a pasted link can be tried before saving.
const siteHref = computed(() => toSiteUrl(draft.value?.url ?? null)?.href)
const reviewsHref = computed(() => toSiteUrl(draft.value?.reviewsUrl ?? null)?.href)

const ratingChecked = computed(() => {
    const checked = company.value?.reviewsCheckedAt
    if (!checked) return null
    return t('pages.companyDetails.checked', {
        date: formatDate(checked, { month: 'short', day: 'numeric', year: 'numeric' }),
    })
})

/** A cleared field is null in the database, not an empty string — otherwise
 *  "has no url" has two spellings and every read has to check for both. */
const toNullable = (value: string) => (value.trim() ? value.trim() : null)

async function save() {
    const current = company.value
    const typed = draft.value
    if (!current || !typed || !typed.name.trim() || ratingProblem.value || saving.value) return
    // Only the fields the user changed, on top of the company as it is now.
    const edited = outside.rebased(typed).draft

    saving.value = true
    saveError.value = null
    try {
        await companyStore.updateCompany({
            id: current.id,
            name: edited.name.trim(),
            url: toNullable(edited.url),
            phone: toNullable(formatPhone(edited.phone)),
            description: toNullable(edited.description),
            reviewsUrl: toNullable(edited.reviewsUrl),
            reviewsRating: readRating(edited.reviewsRating),
        })
        resetDraft()

        // A new url is the one edit that can produce a logo. The update marked
        // the old one stale; this is what acts on it, without making the user
        // press "Find logo" after every url change.
        const saved = company.value
        if (saved && companyLogoNeedsLookup(saved)) void lookUpLogo(saved.id)
        if (saved && companyProfileNeedsLookup(saved)) void lookUpProfile()
    } catch (err) {
        saveError.value = ipcErrorMessage(err)
    } finally {
        saving.value = false
    }
}

trackUnsavedEdit({
    dirty: () => dirty.value,
    open: () => draft.value !== null,
    async save() {
        await save()
        return !dirty.value
    },
    discard: resetDraft,
    problem: () => {
        if (draft.value && !draft.value.name.trim()) return t('pages.companyDetails.nameRequired')
        return ratingProblem.value ?? null
    },
    error: () => saveError.value,
})
const confirmLeave = useUnsavedEditsGuard(() => company.value?.name ?? null)
// Back and forward can go from one company to another, which keeps this page mounted.
onBeforeRouteUpdate((to) => to.params.id === route.params.id || confirmLeave())

/** A website saved here looks its logo up; the logo shows a spinner meanwhile. */
const logoLooking = ref(false)

async function lookUpLogo(id: string) {
    logoLooking.value = true
    try {
        await companyStore.resolveCompanyLogo(id)
    } catch {
        // A miss is recorded on the row, which the Logo modal's status reads; the lookup also reruns at launch.
    } finally {
        logoLooking.value = false
    }
}

const profileLoading = ref(false)
const profileError = ref<string | null>(null)

async function lookUpProfile() {
    const id = company.value?.id
    if (!id || profileLoading.value) return
    profileLoading.value = true
    profileError.value = null
    try {
        await companyStore.resolveCompanyProfile(id)
    } catch (err) {
        profileError.value = ipcErrorMessage(err)
    } finally {
        // A lookup for a company the page has since left must not clear the new one's state.
        if (company.value?.id === id) profileLoading.value = false
    }
}

// A company created since launch has never been looked up; opening it is the cue.
watch(
    () => company.value?.id,
    () => {
        profileLoading.value = false
        profileError.value = null
        if (company.value && companyProfileNeedsLookup(company.value)) void lookUpProfile()
    },
    { immediate: true },
)
</script>
