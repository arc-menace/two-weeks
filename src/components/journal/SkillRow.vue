<template>
    <li
        :data-focus-row="skillId"
        class="border-line flex flex-wrap items-center gap-3 border-x-0 border-t-0 border-b-[1px] border-solid py-2 last:border-b-0"
    >
        <SkillChip
            :name="item.name"
            :years="item.skill?.yearsOfExperience ?? null"
            :years-label="$t('journal.skillsSection.chipYearsLabel')"
            @update:years="(years) => emit('years', item.name, years)"
        />
        <form
            v-if="editing && note !== null"
            class="flex min-w-0 flex-1 items-center gap-2"
            @submit.prevent="emit('save', item.name)"
            @keydown.esc.stop="emit('cancel')"
        >
            <input
                :id="`skill-note-${skillId}`"
                v-model="note"
                :aria-label="$t('journal.skillsSection.noteOn', { name: item.name })"
                :maxlength="MAX_SKILL_NOTE_LENGTH"
                autocomplete="off"
                :placeholder="$t('journal.skillsSection.noteInputPlaceholder')"
                class="tw-field text-ink placeholder:text-ink-faint bg-card h-8 min-w-0 flex-1 rounded-lg border-[1px] border-solid px-3 text-sm transition-colors"
            />
            <AppButton color="primary" size="small" type="submit" :loading="busy">
                {{ $t('common.save') }}
            </AppButton>
            <AppButton variant="text" size="small" @click="emit('cancel')">
                {{ $t('common.cancel') }}
            </AppButton>
        </form>
        <template v-else>
            <!-- A note replaces where it is tagged, which stays in the tooltip. -->
            <span
                v-if="item.skill?.note"
                class="text-ink-soft min-w-0 flex-1 truncate text-sm"
                :title="
                    usesText ? $t('journal.skillsSection.taggedOn', { uses: usesText }) : undefined
                "
            >
                {{ item.skill.note }}
            </span>
            <span
                v-else
                class="text-ink-faint min-w-0 flex-1 truncate text-sm"
                :title="usesText || undefined"
            >
                {{ usesText || $t('journal.skillsSection.notTagged') }}
            </span>
            <AppButton
                variant="text"
                size="small"
                icon
                density="comfortable"
                :aria-label="$t('journal.skillsSection.editNoteOn', { name: item.name })"
                :title="$t('journal.skillsSection.editNote')"
                @click="emit('edit', item)"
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
            @confirm="emit('remove', item.name, item.skill.id)"
        >
            <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
        </ConfirmButton>
        <ChangedOutsideBar
            v-if="editing && changedOutside"
            class="basis-full"
            @reload="emit('reload')"
        />
    </li>
</template>

<script setup lang="ts">
// One skill of the Skills section. Its own component so the section's add form, whose
// every keystroke renders the section, doesn't render each row with it.
import { computed } from 'vue'

import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import SkillChip from '../ui/SkillChip.vue'
import IconPencil from '../../assets/icons/pencil.svg?component'
import IconTrash from '../../assets/icons/trash.svg?component'
import { formatList } from '../../i18n'
import { MAX_SKILL_NOTE_LENGTH, skillKey, type JournalSkill } from '../../shared/skills'
import AppButton from '../ui/AppButton.vue'

const props = defineProps<{
    item: JournalSkill
    /** Its note is the one being edited. */
    editing: boolean
    busy: boolean
    changedOutside: boolean
}>()
// Each names its skill, so the section's handlers are the same functions on every render.
const emit = defineEmits<{
    years: [name: string, years: number | null]
    edit: [item: JournalSkill]
    save: [name: string]
    cancel: []
    remove: [name: string, id: string]
    reload: []
}>()
/** The note as edited so far; null on every row but the one being edited. */
const note = defineModel<string | null>('note', { required: true })

const skillId = computed(() => skillKey(props.item.name))

/** Where it is tagged, each title once. */
const usesText = computed(() =>
    formatList([...new Set(props.item.uses.map((u) => u.title))], 'unit'),
)
</script>
