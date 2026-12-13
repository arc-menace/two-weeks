<template>
    <TagInput
        :id="id"
        v-model="model"
        :label="label"
        :years-of="(tag) => journalStore.skillYears.get(skillKey(tag)) ?? null"
        :years-label="$t('journal.journalTagInput.yearsLabel')"
        @set-years="setYears"
    />
</template>

<script setup lang="ts">
// A journal tag field whose chips carry the user's years with that skill. The
// years are saved at once and shared by every tag with the name, so they don't
// wait for the form's Save.
import TagInput from '../ui/TagInput.vue'
import { ipcErrorMessage } from '../../composables/ipcError'
import { skillKey } from '../../shared/skills'
import { useJournalStore } from '../../store/journal'

defineProps<{ id: string; label: string }>()

const model = defineModel<string[]>({ required: true })
const journalStore = useJournalStore()

async function setYears(tag: string, years: number | null) {
    try {
        await journalStore.setSkillYears(tag, years)
    } catch (err) {
        console.error(`[skills] could not save years for ${tag}:`, ipcErrorMessage(err))
    }
}
</script>
