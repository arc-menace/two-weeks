<template>
    <section class="flex h-full min-h-0 flex-col" :aria-label="$t('resume.journalView.title')">
        <div
            class="border-line text-ink-soft flex min-h-10 flex-none items-center gap-3 border-0 border-b-[1px] border-solid px-3 py-1 text-xs"
        >
            <span>{{ $t('resume.journalView.readOnly') }}</span>
            <RouterLink to="/journal" class="text-brand-600 ms-auto">{{
                $t('resume.journalView.edit')
            }}</RouterLink>
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <div class="flex max-w-3xl flex-col gap-6">
                <p v-if="empty" class="text-ink-soft text-sm">
                    {{ $t('resume.journalView.empty') }}
                </p>

                <section v-if="experiences.length" class="flex flex-col gap-4">
                    <h2 class="text-lg font-semibold">
                        {{ $t('journal.workExperienceSection.title') }}
                    </h2>
                    <article v-for="job in experiences" :key="job.id" class="flex flex-col gap-2">
                        <header class="flex flex-wrap items-baseline gap-x-3">
                            <h3 class="text-base font-semibold">{{ experienceLabel(job) }}</h3>
                            <span class="text-ink-soft text-sm">{{
                                formatMonthRange(job.startMonth, job.endMonth, !!job.startMonth)
                            }}</span>
                        </header>
                        <MarkdownView v-if="job.description" :source="job.description" />
                        <TagList :tags="job.tags" :years-of="yearsOf" />
                        <JournalViewEntry v-for="entry in job.entries" :key="entry.id" :entry />
                    </article>
                </section>

                <section v-if="journal.standaloneEntries.length" class="flex flex-col gap-2">
                    <h2 class="text-lg font-semibold">
                        {{ $t('journal.standaloneEntriesSection.title') }}
                    </h2>
                    <JournalViewEntry
                        v-for="entry in journal.standaloneEntries"
                        :key="entry.id"
                        :entry
                    />
                </section>

                <section v-if="education.length" class="flex flex-col gap-3">
                    <h2 class="text-lg font-semibold">
                        {{ $t('journal.educationSection.title') }}
                    </h2>
                    <article v-for="item in education" :key="item.id" class="flex flex-col gap-1">
                        <header class="flex flex-wrap items-baseline gap-x-3">
                            <h3 class="text-base font-semibold">{{ item.school }}</h3>
                            <span class="text-ink-soft text-sm">{{
                                formatMonthRange(item.startMonth, item.endMonth)
                            }}</span>
                        </header>
                        <p v-if="educationSummary(item)" class="text-ink-soft text-sm">
                            {{ educationSummary(item) }}
                        </p>
                        <MarkdownView v-if="item.description" :source="item.description" />
                    </article>
                </section>

                <section v-if="certifications.length" class="flex flex-col gap-3">
                    <h2 class="text-lg font-semibold">
                        {{ $t('journal.certificationSection.title') }}
                    </h2>
                    <article
                        v-for="item in certifications"
                        :key="item.id"
                        class="flex flex-col gap-1"
                    >
                        <header class="flex flex-wrap items-baseline gap-x-3">
                            <h3 class="text-base font-semibold">{{ item.name }}</h3>
                            <span v-if="item.issuer" class="text-ink-soft text-sm">{{
                                item.issuer
                            }}</span>
                            <span class="text-ink-soft text-sm">{{
                                formatCertificationDates(item.issuedMonth, item.expiresMonth, today)
                            }}</span>
                        </header>
                        <MarkdownView v-if="item.description" :source="item.description" />
                    </article>
                </section>

                <section v-if="awards.length" class="flex flex-col gap-3">
                    <h2 class="text-lg font-semibold">{{ $t('journal.awardSection.title') }}</h2>
                    <article v-for="item in awards" :key="item.id" class="flex flex-col gap-1">
                        <header class="flex flex-wrap items-baseline gap-x-3">
                            <h3 class="text-base font-semibold">{{ item.name }}</h3>
                            <span v-if="item.issuer" class="text-ink-soft text-sm">{{
                                item.issuer
                            }}</span>
                            <span v-if="item.receivedMonth" class="text-ink-soft text-sm">{{
                                formatMonth(item.receivedMonth)
                            }}</span>
                        </header>
                        <MarkdownView v-if="item.description" :source="item.description" />
                    </article>
                </section>

                <section v-if="skills.length" class="flex flex-col gap-2">
                    <h2 class="text-lg font-semibold">{{ $t('journal.skillsSection.title') }}</h2>
                    <TagList :tags="skills" :years-of="yearsOf" />
                </section>
            </div>
        </div>
    </section>
</template>

<script setup lang="ts">
// The work journal as a read-only tab, to read beside a resume while writing it.
// Editing stays on the Journal page; this reads the store, so edits there show live.
import { computed } from 'vue'
import JournalViewEntry from './JournalViewEntry.vue'
import MarkdownView from '../ui/MarkdownView.vue'
import TagList from '../ui/TagList.vue'
import { t } from '../../i18n'
import type { Education } from '../../models'
import {
    compareAwards,
    compareCertifications,
    compareEducation,
    compareWorkExperiences,
    experienceLabel,
    formatCertificationDates,
    formatMonth,
    formatMonthRange,
    monthOf,
} from '../../shared/journal'
import { skillKey } from '../../shared/skills'
import { useJournalStore } from '../../store/journal'

const journal = useJournalStore()
const today = monthOf(new Date())

const experiences = computed(() => [...journal.workExperiences].sort(compareWorkExperiences))
const education = computed(() => [...journal.education].sort(compareEducation))
const certifications = computed(() => [...journal.certifications].sort(compareCertifications))
const awards = computed(() => [...journal.awards].sort(compareAwards))
const skills = computed(() => journal.journalSkills.map((s) => s.name))

const empty = computed(
    () =>
        !experiences.value.length &&
        !journal.standaloneEntries.length &&
        !education.value.length &&
        !certifications.value.length &&
        !awards.value.length &&
        !skills.value.length,
)

const yearsOf = (tag: string) => journal.skillYears.get(skillKey(tag)) ?? null

function educationSummary(e: Education) {
    const degree = [e.degree, e.fieldOfStudy].filter(Boolean).join(', ')
    return [
        degree,
        e.gpa ? t('journal.educationItem.gpa', { gpa: e.gpa }) : '',
        e.graduated ? '' : t('journal.educationItem.didNotGraduate'),
    ]
        .filter(Boolean)
        .join(' · ')
}
</script>
