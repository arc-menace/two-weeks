<template>
    <JournalSection id="skills" data-focus-list :title="$t('journal.skillsSection.title')">
        <template #actions>
            <AddButton
                :label="$t('journal.skillsSection.add')"
                data-focus-fallback
                :disabled="adding"
                @click="startAdding"
            />
        </template>

        <div class="bg-card rounded-card shadow-card flex flex-col gap-4 p-5">
            <div v-if="addDraft" class="flex flex-col gap-2">
                <form
                    id="skill-new-form"
                    class="flex flex-wrap items-end gap-4"
                    @submit.prevent="saveNew"
                >
                    <TextField
                        id="skill-new-name"
                        v-model="addDraft.name"
                        :label="$t('journal.skillsSection.skill')"
                        :placeholder="$t('journal.skillsSection.skillPlaceholder')"
                        input-class="w-56"
                    />
                    <TextField
                        id="skill-new-years"
                        v-model="addDraft.years"
                        :label="$t('journal.skillsSection.years')"
                        type="number"
                        :suffix="$t('journal.skillsSection.yearsSuffix')"
                        input-class="w-20"
                        min="0"
                        :max="MAX_SKILL_YEARS"
                    />
                    <TextField
                        id="skill-new-note"
                        v-model="addDraft.note"
                        :label="$t('journal.skillsSection.note')"
                        :placeholder="$t('journal.skillsSection.notePlaceholder')"
                        class="min-w-48 flex-1"
                        :maxlength="MAX_SKILL_NOTE_LENGTH"
                    />
                </form>
                <JournalFormButtons
                    form="skill-new-form"
                    :saving="busy"
                    :error="error"
                    :problem="problem"
                    :show-problem="!!addDraft.name.trim()"
                    @cancel="cancel"
                />
            </div>

            <ul v-if="skills.length" ref="list" class="m-0 flex list-none flex-col p-0">
                <SkillRow
                    v-for="row in rows"
                    :key="row.key"
                    :item="row.item"
                    :editing="editingId === row.key"
                    :note="editingId === row.key ? editDraft : null"
                    :busy="editingId === row.key && busy"
                    :changed-outside="editingId === row.key && changedOutside"
                    @years="setYears"
                    @edit="editNote"
                    @save="saveNote"
                    @cancel="cancel"
                    @remove="remove"
                    @reload="reload"
                    @update:note="setNote"
                />
            </ul>
            <p v-else-if="!adding" class="text-ink-soft py-3 text-center text-sm">
                {{ $t('journal.skillsSection.empty') }}
            </p>
            <p v-if="shownListError" class="text-danger text-sm" role="alert">
                {{ shownListError }}
            </p>
        </div>
    </JournalSection>
</template>

<script setup lang="ts">
// Every skill the journal names: skill rows (the user's years and note) merged
// with tags by name. A skill only a row knows about can be deleted here; a tagged
// one goes away when its tags do.
import { computed, nextTick, ref, useTemplateRef } from 'vue'

import JournalFormButtons from './JournalFormButtons.vue'
import JournalSection from './JournalSection.vue'
import SkillRow from './SkillRow.vue'
import TextField from '../ui/TextField.vue'
import { formatNumber, t } from '../../i18n'
import { removeRowById } from '../../composables/deleteFocus'
import { ipcErrorMessage } from '../../composables/ipcError'
import { useListEditor } from '../../composables/listEditor'
import {
    isValidSkillYears,
    MAX_SKILL_NOTE_LENGTH,
    MAX_SKILL_YEARS,
    skillKey,
    type JournalSkill,
} from '../../shared/skills'
import { useJournalStore } from '../../store/journal'
import AddButton from '../ui/AddButton.vue'

const journalStore = useJournalStore()
const skills = computed(() => journalStore.journalSkills)
// Keyed once per list, not per render: the add form renders this section on every keystroke.
const rows = computed(() => skills.value.map((item) => ({ item, key: skillKey(item.name) })))

type NewSkillDraft = { name: string; years: string | number | null; note: string }

// Editing is the note alone, by skill key, since the row may not have a skill row yet.
const {
    adding,
    editingId,
    addDraft,
    editDraft,
    busy,
    error,
    changedOutside,
    reload,
    startAdding: openAdd,
    startEditing,
    cancel,
    submitAdd,
    submitEdit,
    askBeforeLeaving,
} = useListEditor<NewSkillDraft, string>({
    editDraftOf: (key) => {
        const item = skills.value.find((s) => skillKey(s.name) === key)
        return item ? (item.skill?.note ?? '') : null
    },
})

// Years and delete save at once, beside the forms, so they don't wait on the forms' busy flag.
const listError = ref<string | null>(null)
const shownListError = computed(() => listError.value ?? (adding.value ? null : error.value))

/** True when the write succeeded. */
async function writeList(write: () => Promise<unknown>) {
    listError.value = null
    try {
        await write()
        return true
    } catch (err) {
        listError.value = ipcErrorMessage(err)
        return false
    }
}

const setYears = (name: string, years: number | null) =>
    writeList(() => journalStore.setSkillYears(name, years))

const list = useTemplateRef<HTMLElement>('list')
const remove = (name: string, id: string) =>
    removeRowById(list.value, skillKey(name), () => writeList(() => journalStore.deleteSkill(id)))

async function editNote(item: JournalSkill) {
    startEditing(skillKey(item.name), item.skill?.note ?? '')
    await nextTick()
    document.getElementById(`skill-note-${skillKey(item.name)}`)?.focus()
}

async function saveNote(name: string) {
    await submitEdit((note) => journalStore.setSkillNote(name, note))
}

const setNote = (note: string | null) => (editDraft.value = note)

const problem = computed(() => {
    const draft = addDraft.value
    if (!draft) return null
    const name = draft.name.trim()
    if (!name) return t('journal.skillsSection.errors.nameRequired')
    if (journalStore.journalSkillKeys.has(skillKey(name))) {
        return t('journal.skillsSection.errors.duplicate')
    }
    const years = String(draft.years ?? '').trim()
    if (years && !isValidSkillYears(Number(years))) {
        return t('journal.skillsSection.errors.years', { max: formatNumber(MAX_SKILL_YEARS) })
    }
    return null
})

function startAdding() {
    openAdd({ name: '', years: '', note: '' })
    journalStore.setJournalCollapsed('section:skills', false)
}

askBeforeLeaving(
    async () => {
        if (adding.value) return saveNew()
        const item = skills.value.find((s) => skillKey(s.name) === editingId.value)
        if (item) await saveNote(item.name)
    },
    () => problem.value,
)

async function saveNew() {
    if (problem.value !== null) return
    await submitAdd((draft) => {
        const years = String(draft.years ?? '').trim()
        return journalStore.createSkill({
            name: draft.name.trim(),
            yearsOfExperience: years ? Number(years) : null,
            note: draft.note.trim() || null,
        })
    })
}
</script>
