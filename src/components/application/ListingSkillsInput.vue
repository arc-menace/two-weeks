<template>
    <TagInput
        :id="id"
        v-model="names"
        :label="$t('application.listingSkillsInput.label')"
        :placeholder="$t('application.listingSkillsInput.placeholder')"
        :years-of="(name) => skillNamed(name)?.years ?? null"
        :years-label="$t('application.listingSkillsInput.yearsLabel')"
        at-least
        :tone-of="toneOf"
        :hint-of="hintOf"
        @set-years="setYears"
    />
</template>

<script setup lang="ts">
// A listing's skills as chips, each with the years the listing asks for. A
// skill in the journal is outlined; one the user has fewer years with than
// asked shows its years in red.
import { computed } from 'vue'

import TagInput from '../ui/TagInput.vue'
import type { JobListingSkill } from '../../models'
import { formatSkillYears, matchSkill, skillKey, type SkillTone } from '../../shared/skills'
import { useJournalStore } from '../../store/journal'
import { t } from '../../i18n'

defineProps<{ id: string }>()

const model = defineModel<JobListingSkill[]>({ required: true })
const journalStore = useJournalStore()

const skillNamed = (name: string) => model.value.find((s) => s.name === name)

/** Names in and out of TagInput; a kept name keeps its years. */
const names = computed({
    get: () => model.value.map((s) => s.name),
    set: (next) => {
        model.value = next.map((name) => skillNamed(name) ?? { name, years: null })
    },
})

function setYears(name: string, years: number | null) {
    model.value = model.value.map((s) => (s.name === name ? { ...s, years } : s))
}

function toneOf(name: string): SkillTone {
    const skill = skillNamed(name)
    const match = skill && matchSkill(skill, journalStore.journalSkillKeys, journalStore.skillYears)
    return match ?? 'unmatched'
}

function hintOf(name: string): string | undefined {
    if (toneOf(name) === 'unmatched') return undefined
    const years = journalStore.skillYears.get(skillKey(name))
    return years === undefined
        ? t('application.listingSkillsInput.inJournal')
        : t('application.listingSkillsInput.inJournalYears', { years: formatSkillYears(years) })
}
</script>
