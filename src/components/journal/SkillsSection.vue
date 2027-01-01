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
                <li
                    v-for="item in skills"
                    :key="skillKey(item.name)"
                    :data-focus-row="skillKey(item.name)"
                    class="border-line flex flex-wrap items-center gap-3 border-x-0 border-t-0 border-b-[1px] border-solid py-2 last:border-b-0"
                >
                    <SkillChip
                        :name="item.name"
                        :years="item.skill?.yearsOfExperience ?? null"
                        :years-label="$t('journal.skillsSection.chipYearsLabel')"
                        @update:years="(years) => setYears(item.name, years)"
                    />
                    <form
                        v-if="editingId === skillKey(item.name) && editDraft !== null"
                        class="flex min-w-0 flex-1 items-center gap-2"
                        @submit.prevent="saveNote(item.name)"
                        @keydown.esc.stop="cancel"
                    >
                        <input
                            :id="`skill-note-${skillKey(item.name)}`"
                            v-model="editDraft"
                            :aria-label="$t('journal.skillsSection.noteOn', { name: item.name })"
                            :maxlength="MAX_SKILL_NOTE_LENGTH"
                            autocomplete="off"
                            :placeholder="$t('journal.skillsSection.noteInputPlaceholder')"
                            class="tw-field text-ink placeholder:text-ink-faint bg-card h-8 min-w-0 flex-1 rounded-lg border-[1px] border-solid px-3 text-sm transition-colors"
                        />
                        <AppButton color="primary" size="small" type="submit" :loading="busy">
                            {{ $t('common.save') }}
                        </AppButton>
                        <AppButton variant="text" size="small" @click="cancel">
                            {{ $t('common.cancel') }}
                        </AppButton>
                    </form>
                    <template v-else>
                        <!-- A note replaces where it is tagged, which stays in the tooltip. -->
                        <span
                            v-if="item.skill?.note"
                            class="text-ink-soft min-w-0 flex-1 truncate text-sm"
                            :title="
                                usesText(item)
                                    ? $t('journal.skillsSection.taggedOn', { uses: usesText(item) })
                                    : undefined
                            "
                        >
                            {{ item.skill.note }}
                        </span>
                        <span
                            v-else
                            class="text-ink-faint min-w-0 flex-1 truncate text-sm"
                            :title="usesText(item) || undefined"
                        >
                            {{ usesText(item) || $t('journal.skillsSection.notTagged') }}
                        </span>
                        <AppButton
                            variant="text"
                            size="small"
                            icon
                            density="comfortable"
                            :aria-label="
                                $t('journal.skillsSection.editNoteOn', { name: item.name })
                            "
                            :title="$t('journal.skillsSection.editNote')"
                            @click="editNote(item)"
                        >
                            <IconPencil class="h-3.5 w-3.5" aria-hidden="true" />
                        </AppButton>
                    </template>
                    <ConfirmButton
                        v-if="item.skill && item.uses.length === 0"
                        color="error"
                        density="comfortable"
                        :label="$t('journal.skillsSection.deleteSkill', { name: item.name })"
                        :prompt="$t('journal.skillsSection.deletePrompt')"
                        :confirm-label="$t('common.delete')"
                        @confirm="remove(item.name, item.skill.id)"
                    >
                        <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                    </ConfirmButton>
                    <ChangedOutsideBar
                        v-if="editingId === skillKey(item.name) && changedOutside"
                        class="basis-full"
                        @reload="reload"
                    />
                </li>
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
import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import SkillChip from '../ui/SkillChip.vue'
import TextField from '../ui/TextField.vue'
import IconPencil from '../../assets/icons/pencil.svg?component'
import IconTrash from '../../assets/icons/trash.svg?component'
import { formatList, formatNumber, t } from '../../i18n'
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
import AppButton from '../ui/AppButton.vue'

const journalStore = useJournalStore()
const skills = computed(() => journalStore.journalSkills)

/** Where it is tagged, each title once. */
function usesText(item: JournalSkill) {
    return formatList([...new Set(item.uses.map((u) => u.title))], 'unit')
}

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
