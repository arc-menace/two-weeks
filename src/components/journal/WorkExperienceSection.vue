<template>
    <JournalSection
        id="work-experience"
        data-focus-list
        :title="$t('journal.workExperienceSection.title')"
    >
        <template #actions>
            <AddButton
                :label="$t('journal.workExperienceSection.add')"
                data-focus-fallback
                :disabled="newDraft !== null"
                @click="startAdding"
            />
        </template>

        <div class="flex flex-col gap-4">
            <Transition name="new-card">
                <div
                    v-if="newDraft"
                    class="bg-card rounded-card shadow-card flex flex-col gap-5 p-5"
                >
                    <div class="-mb-1 flex items-center gap-3">
                        <h3 class="text-base font-semibold">
                            {{ $t('journal.workExperienceSection.newHeading') }}
                        </h3>
                        <InterviewButtons
                            v-if="aiEnabled"
                            class="ms-auto"
                            :started="started"
                            :answered="answered"
                            @open="interviewOpen = true"
                            @discard="discardConversation"
                        />
                    </div>
                    <WorkExperienceForm
                        v-model="newDraft"
                        id-prefix="experience-new"
                        :saving="saving"
                        :error="error"
                        :blocked="entryEditBlocks"
                        @save="saveNew"
                        @cancel="cancelNew"
                    >
                        <PendingEntryList
                            v-if="pendingEntries.length"
                            v-model="pendingEntries"
                            v-model:editing="editingEntry"
                            empty-focus-id="experience-new-tags"
                        />
                    </WorkExperienceForm>
                    <InterviewDialog
                        v-model="interviewOpen"
                        :interview="interview"
                        :target="{ kind: 'job', id: null }"
                        :draft="interviewContext"
                        :apply-blocked="entryEditBlocks"
                        @apply="applyInterview"
                    />
                </div>
            </Transition>

            <article
                v-for="group in groups"
                :key="group.key"
                class="bg-card rounded-card shadow-card p-5"
            >
                <header class="flex items-center gap-3" :class="isCollapsed(group) ? '' : 'mb-4'">
                    <CollapseToggle
                        :model-value="isCollapsed(group)"
                        :label="
                            group.company?.name ?? $t('journal.workExperienceSection.noCompany')
                        "
                        :controls="`experience-group-${group.key}`"
                        class="-me-1.5"
                        @update:model-value="setCollapsed(group, $event)"
                    />
                    <template v-if="group.company">
                        <CompanyLogo :company="group.company" :size="36" />
                        <RouterLink
                            :to="`/companies/${group.company.id}`"
                            class="text-ink text-lg font-semibold no-underline hover:underline"
                        >
                            {{ group.company.name }}
                        </RouterLink>
                    </template>
                    <template v-else>
                        <div
                            class="bg-card text-ink-faint flex h-9 w-9 items-center justify-center rounded-lg"
                        >
                            <IconBriefcase class="h-4 w-4" aria-hidden="true" />
                        </div>
                        <span class="text-ink-soft text-lg font-semibold">
                            {{ $t('journal.workExperienceSection.noCompany') }}
                        </span>
                    </template>
                    <span v-if="isCollapsed(group)" class="text-ink-faint ms-auto text-sm">
                        {{ collapsedSummary(group) }}
                    </span>
                </header>

                <!-- v-show, not v-if: collapsing must not throw away an edit in progress. -->
                <div
                    v-show="!isCollapsed(group)"
                    :id="`experience-group-${group.key}`"
                    class="flex flex-col"
                >
                    <WorkExperienceRole
                        v-for="(experience, index) in group.experiences"
                        :key="experience.id"
                        :experience="experience"
                        :moved-to="
                            experience.company?.id === group.company?.id
                                ? undefined
                                : (experience.company?.name ??
                                  $t('journal.workExperienceSection.noCompany'))
                        "
                        :class="
                            index > 0
                                ? 'border-line mt-5 border-x-0 border-b-0 border-t-[1px] border-solid pt-5'
                                : ''
                        "
                        @edit-contact="editContact"
                        @reveal="setCollapsed(group, false)"
                    />
                </div>
            </article>

            <!-- Same transition as the new card, so the two trade places rather than stack. -->
            <Transition name="new-card">
                <div
                    v-if="groups.length === 0 && !newDraft"
                    class="bg-card rounded-card shadow-card text-ink-soft px-5 py-8 text-center text-sm"
                >
                    {{ $t('journal.workExperienceSection.empty') }}
                </div>
            </Transition>
        </div>

        <ContactModal v-model="contactModalOpen" :contact-id="editingContactId" />
    </JournalSection>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'

import ContactModal from '../company/ContactModal.vue'
import InterviewButtons from './InterviewButtons.vue'
import InterviewDialog from './InterviewDialog.vue'
import JournalSection from './JournalSection.vue'
import PendingEntryList from './PendingEntryList.vue'
import WorkExperienceForm from './WorkExperienceForm.vue'
import WorkExperienceRole from './WorkExperienceRole.vue'
import CollapseToggle from '../ui/CollapseToggle.vue'
import CompanyLogo from '../company/CompanyLogo.vue'
import IconBriefcase from '../../assets/icons/briefcase.svg?component'
import { ipcErrorMessage } from '../../composables/ipcError'
import { useJournalInterview, watchKeptForm } from '../../composables/journalInterview'
import { trackUnsavedEdit, useOpenFormsInside } from '../../composables/unsavedEdits'
import {
    entryDraftFromInterview,
    experienceDraftFromInterview,
    experienceDraftOf,
    experienceDraftProblem,
    experienceFromDraft,
    interviewContextOf,
    ownEntryFromDraft,
    sameDraft,
    type EntryDraft,
    type ExperienceDraft,
} from '../../drafts/journalDraft'
import type { Company, WorkExperience } from '../../models'
import {
    resultOfWorkingCopy,
    type InterviewDraftContext,
    type InterviewWorkingCopy,
} from '../../shared/ai'
import { findCompanyByName } from '../../shared/companyName'
import { formatNumber, t } from '../../i18n'
import { compareWorkExperiences, formatMonthRange } from '../../shared/journal'
import { useCompanyStore } from '../../store/companies'
import { useJournalStore } from '../../store/journal'
import AddButton from '../ui/AddButton.vue'

const companyStore = useCompanyStore()
const journalStore = useJournalStore()

type Group = { key: string; company: Company | null; experiences: WorkExperience[] }

/**
 * Sorted, then consecutive roles at the same company share a card — a
 * promotion reads as one employer. Only consecutive ones: a return to an
 * old employer after a job elsewhere is a separate stint. No company is
 * never grouped, since "unknown" is not a shared employer.
 */
const grouped = computed<Group[]>(() => {
    const sorted = [...journalStore.workExperiences].sort(compareWorkExperiences)
    const result: Group[] = []
    for (const experience of sorted) {
        const last = result.at(-1)
        if (last?.company && experience.company && last.company.id === experience.company.id) {
            last.experiences.push(experience)
        } else {
            const key = `role-${experience.id}`
            result.push({ key, company: experience.company, experiences: [experience] })
        }
    }
    // Keyed by company and stint, not a role, so deleting or re-dating a role keeps collapse
    // state. Stints count from the oldest, so a newer stint added later doesn't renumber old ones.
    const stints = new Map<string, number>()
    for (const group of result.toReversed()) {
        if (!group.company) continue
        const id = group.company.id
        const stint = (stints.get(id) ?? 0) + 1
        stints.set(id, stint)
        group.key = stint === 1 ? `company-${id}` : `company-${id}-${stint}`
    }
    return result
})

/** `shown` with its jobs as they are now: a gone one dropped, a new one on a card of its own. */
function heldGroups(shown: Group[], next: Group[]): Group[] {
    const jobs = new Map(next.flatMap((g) => g.experiences).map((e) => [e.id, e]))
    const held = shown.flatMap((group) => {
        const experiences = group.experiences.flatMap(({ id }) => jobs.get(id) ?? [])
        experiences.forEach(({ id }) => jobs.delete(id))
        if (!experiences.length) return []
        // The card's company while any of its jobs is there, else the one they moved to.
        const companies = experiences.map((e) => e.company)
        const company = companies.find((c) => c?.id === group.company?.id) ?? companies[0] ?? null
        return [{ ...group, company, experiences }]
    })
    const added = [...jobs.values()].map((e) => ({
        key: `new-${e.id}`,
        company: e.company,
        experiences: [e],
    }))
    return [...added, ...held]
}

// Moving a job to another card mounts its forms again, which loses what is typed in them, so the
// cards stay as they are until no form in them is open.
const groups = shallowRef(grouped.value)
watch([grouped, useOpenFormsInside()], ([next, open]) => {
    groups.value = open ? heldGroups(groups.value, next) : next
})

// Collapse state is in the store, so it survives leaving the page.
const isCollapsed = (group: Group) => journalStore.journalCollapsed.has(`group:${group.key}`)

function setCollapsed(group: Group, collapsed: boolean) {
    journalStore.setJournalCollapsed(`group:${group.key}`, collapsed)
}

/** What a shut card still says: how many roles, and the span they cover. */
function collapsedSummary(group: Group) {
    // Held cards keep their order, so a date changed since isn't in place yet.
    const roles = group.experiences.toSorted(compareWorkExperiences)
    const newest = roles[0]
    const oldest = roles.at(-1)!
    // A null end only means "current" on a role that has a start; see compareWorkExperiences.
    const current = newest.endMonth === null && newest.startMonth !== null
    const span = formatMonthRange(oldest.startMonth, newest.endMonth, current)
    if (roles.length === 1) return span || newest.title
    const count = t(
        'journal.workExperienceSection.roles',
        { count: formatNumber(roles.length) },
        roles.length,
    )
    return [count, span].filter(Boolean).join(' · ')
}

// "Add experience" opens a draft card; nothing is written until Save.
const newDraft = ref<ExperienceDraft | null>(null)
/** The form as it opened, or as the interview's transcript has it: what leaving the page doesn't lose. */
const keptDraft = shallowRef(experienceDraftOf(null))
const saving = ref(false)
const error = ref<string | null>(null)
/** From an interview; written with the experience in one transaction. */
const pendingEntries = ref<EntryDraft[]>([])
const editingEntry = ref(false)
// Save would skip the open edit, and applying the interview replaces the highlights under it.
const entryEditBlocks = computed(() =>
    editingEntry.value ? t('journal.workExperienceSection.finishEditingFirst') : null,
)

// The interview belongs to the draft: it lives until Save changes, Save, Cancel or
// Discard, and hiding its dialog does not end it. Its transcript keeps the form too, so
// an unfinished one reopens the card after leaving the page or a crash.
const {
    aiEnabled,
    interview,
    open: interviewOpen,
    started,
    answered,
    end: endInterview,
    finish: finishInterview,
    discard: discardInterview,
} = useJournalInterview(
    () => ({ kind: 'job', id: null }),
    (saved) => {
        if (newDraft.value) return false
        startAdding()
        if (saved.draft)
            keptDraft.value = experienceDraftFromContext(saved.draft as InterviewDraftContext)
        newDraft.value = { ...keptDraft.value, tags: [...keptDraft.value.tags] }
        return true
    },
)
watchKeptForm(
    interview,
    () => newDraft.value,
    (form) => (keptDraft.value = form),
)

/** The form as the transcript kept it. A company is matched by name, else made on save. */
function experienceDraftFromContext(context: InterviewDraftContext): ExperienceDraft {
    const company = context.companyName
        ? findCompanyByName(companyStore.companies, context.companyName)
        : null
    return {
        title: context.title,
        companyId: company?.id ?? null,
        newCompanyName: company ? '' : (context.companyName ?? ''),
        startMonth: context.startMonth ?? '',
        endMonth: context.endMonth ?? '',
        current: context.current,
        description: context.description ?? '',
        tags: [...context.tags],
    }
}

const interviewContext = computed(() => {
    const draft = newDraft.value ?? experienceDraftOf(null)
    const company = companyStore.companies.find((c) => c.id === draft.companyId)
    return interviewContextOf(draft, company?.name ?? (draft.newCompanyName.trim() || null))
})

function startAdding() {
    keptDraft.value = experienceDraftOf(null)
    newDraft.value = experienceDraftOf(null)
    pendingEntries.value = []
    error.value = null
    // The draft lives inside the section, so a shut section would hide it.
    journalStore.setJournalCollapsed('section:work-experience', false)
}

function closeDraft() {
    newDraft.value = null
    pendingEntries.value = []
    editingEntry.value = false
    interviewOpen.value = false
}

/** The card stays open with what was typed, which is now nowhere else. */
function discardConversation() {
    keptDraft.value = experienceDraftOf(null)
    void discardInterview()
}

function cancelNew() {
    closeDraft()
    void discardInterview()
    error.value = null
}

function applyInterview(copy: InterviewWorkingCopy) {
    const result = resultOfWorkingCopy(copy as InterviewWorkingCopy<InterviewDraftContext>)
    error.value = null
    // The AI sees the picked company, so it names another only when the user said so.
    const picked = companyStore.companies.find((c) => c.id === newDraft.value?.companyId)
    // A company it names that doesn't exist yet is made by Save, so Cancel leaves none behind.
    const company = companyStore.companyLinkFor(result.experience.companyName, picked ?? null)
    newDraft.value = experienceDraftFromInterview(result, company)
    keptDraft.value = experienceDraftOf(null)
    pendingEntries.value = result.entries.map(entryDraftFromInterview)
    void endInterview()
}

async function saveNew() {
    if (!newDraft.value || saving.value) return
    saving.value = true
    error.value = null
    // One write, so a refused entry keeps the whole draft open to fix and retry.
    try {
        const id = await journalStore.createWorkExperienceWithEntries({
            ...experienceFromDraft(newDraft.value),
            ...companyStore.pickedCompanyLink(
                newDraft.value.companyId,
                newDraft.value.newCompanyName,
            ),
            entries: pendingEntries.value.map(ownEntryFromDraft),
        })
        closeDraft()
        void finishInterview(id)
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        saving.value = false
    }
}

const problem = () =>
    entryEditBlocks.value ?? (newDraft.value && experienceDraftProblem(newDraft.value))
// The interview's highlights count: filling the form ended the interview.
trackUnsavedEdit({
    open: () => newDraft.value !== null,
    dirty: () =>
        newDraft.value !== null &&
        (pendingEntries.value.length > 0 || !sameDraft(newDraft.value, keptDraft.value)),
    async save() {
        await saveNew()
        return newDraft.value === null
    },
    // An interview still going stays on disk; only Cancel or its own Discard drops it.
    discard: () => (started.value ? closeDraft() : cancelNew()),
    problem,
    error: () => error.value,
    // Saving the job would end the interview.
    alwaysAsk: () => started.value,
})

// One modal for the whole section; a person can be on several jobs.
const contactModalOpen = ref(false)
const editingContactId = ref<string | null>(null)

function editContact(id: string) {
    editingContactId.value = id
    contactModalOpen.value = true
}
</script>

<style scoped>
/* At height 0 the -1rem margin cancels the list's gap, so nothing jumps when the card goes. */
.new-card-enter-active,
.new-card-leave-active {
    interpolate-size: allow-keywords;
    overflow: hidden;
    transition:
        height 200ms ease,
        padding 200ms ease,
        margin 200ms ease,
        opacity 200ms ease;
}

.new-card-enter-from,
.new-card-leave-to {
    height: 0;
    padding-block: 0;
    margin-bottom: -1rem;
    opacity: 0;
}
</style>
