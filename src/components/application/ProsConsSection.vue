<template>
    <!-- A plain root for the delete's focus lookups, which reach the header's add buttons too. -->
    <div ref="root">
        <PaneSection :title="$t('application.prosConsSection.title')" class="@container">
            <template #summary>
                <span
                    v-if="entries.length"
                    class="text-sm font-semibold"
                    :class="
                        score > 0 ? 'text-brand-600' : score < 0 ? 'text-danger' : 'text-ink-soft'
                    "
                >
                    {{ $t('application.prosConsSection.score', { score: signedScore(score) }) }}
                </span>
            </template>
            <!-- With nothing to list, the add buttons move up here and the columns go, so the section is one line. -->
            <template v-if="empty" #actions>
                <AppButton
                    v-for="side in SIDES"
                    :key="side.value"
                    :data-focus-fallback="side.value"
                    variant="tonal"
                    size="small"
                    :disabled="busy"
                    @click="startAdding(side.value)"
                >
                    <IconPlus class="me-1.5 h-3 w-3" aria-hidden="true" />
                    {{ $t(side.add) }}
                </AppButton>
            </template>

            <div v-if="!empty" class="grid gap-4 @2xl:grid-cols-2">
                <div
                    v-for="side in SIDES"
                    :key="side.value"
                    data-focus-list
                    class="flex min-w-0 flex-col gap-1"
                >
                    <h3 class="text-ink text-sm font-semibold">{{ $t(side.heading) }}</h3>

                    <ul v-if="bySide[side.value].length" class="flex list-none flex-col gap-1 p-0">
                        <li
                            v-for="entry in bySide[side.value]"
                            :key="entry.key"
                            :data-focus-row="entry.key"
                            class="border-line rounded-lg border-[1px] border-solid px-3 py-2"
                        >
                            <ChangedOutsideBar
                                v-if="entry.item && editingId === entry.key && changedOutside"
                                class="mb-2"
                                @reload="reload"
                            />
                            <ProConForm
                                v-if="entry.item && editingId === entry.key && editDraft"
                                :id="`procon-${entry.key}`"
                                v-model="editDraft"
                                :busy="busy"
                                @save="saveEdit(entry.item)"
                                @cancel="cancel"
                            >
                                <AppButton
                                    variant="text"
                                    size="small"
                                    color="error"
                                    :disabled="busy"
                                    @click="remove(entry.item, side.value)"
                                >
                                    {{ $t('common.delete') }}
                                </AppButton>
                            </ProConForm>

                            <div v-else class="flex items-center gap-2">
                                <span
                                    class="w-7 shrink-0 text-sm font-semibold tabular-nums"
                                    :class="side.value === 'pro' ? 'text-brand-600' : 'text-danger'"
                                >
                                    {{ side.value === 'pro' ? '+' : '−' }}{{ entry.weight }}
                                </span>
                                <div class="min-w-0 flex-1">
                                    <div class="flex items-center gap-2">
                                        <span class="min-w-0 truncate text-sm">{{
                                            entry.title
                                        }}</span>
                                        <span
                                            v-if="!entry.item"
                                            class="text-ink-faint border-line shrink-0 rounded border-[1px] border-solid px-1 text-xs"
                                            :title="$t('application.prosConsSection.autoTitle')"
                                        >
                                            {{ $t('application.prosConsSection.auto') }}
                                        </span>
                                    </div>
                                    <p
                                        v-if="entry.notes"
                                        class="text-ink-soft mt-0.5 max-h-40 overflow-y-auto text-sm break-words whitespace-pre-line"
                                    >
                                        {{ entry.notes }}
                                    </p>
                                </div>
                                <AppButton
                                    v-if="entry.item"
                                    icon
                                    variant="text"
                                    size="small"
                                    class="-my-1"
                                    :aria-label="$t('common.edit')"
                                    :title="$t('common.edit')"
                                    :disabled="busy"
                                    @click="startEditing(entry.item)"
                                >
                                    <IconPen class="h-3.5 w-3.5" aria-hidden="true" />
                                </AppButton>
                            </div>
                        </li>
                    </ul>

                    <div
                        v-if="addDraft?.side === side.value"
                        class="border-line rounded-lg border-[1px] border-dashed px-3 py-2"
                    >
                        <ProConForm
                            :id="`procon-new-${side.value}`"
                            v-model="addDraft.fields"
                            :busy="busy"
                            :save-label="$t('common.add')"
                            @save="add"
                            @cancel="cancel"
                        />
                    </div>
                    <AppButton
                        v-else
                        :data-focus-fallback="side.value"
                        variant="tonal"
                        size="small"
                        class="self-start"
                        :disabled="busy"
                        @click="startAdding(side.value)"
                    >
                        <IconPlus class="me-1.5 h-3 w-3" aria-hidden="true" />
                        {{ $t(side.add) }}
                    </AppButton>
                </div>
            </div>
            <p v-if="error" role="alert" class="text-danger mt-1 text-sm">{{ error }}</p>
        </PaneSection>
    </div>
</template>

<script setup lang="ts">
// An application's pros and cons: the user's own, written immediately like the
// timeline, plus whatever the auto rules in Settings match, which are read-only here.
import { computed, useTemplateRef, watch } from 'vue'

import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import PaneSection from '../ui/PaneSection.vue'
import ProConForm from './ProConForm.vue'
import IconPen from '../../assets/icons/pen-to-square.svg?component'
import IconPlus from '../../assets/icons/plus.svg?component'
import { removeRowById } from '../../composables/deleteFocus'
import { useListEditor } from '../../composables/listEditor'
import { newProConDraft, type ProConDraft } from '../../drafts/proConDraft'
import type { ApplicationProCon, ApplicationTracker, ProConSide } from '../../models'
import { proConScore, signedScore } from '../../shared/prosCons'
import { useApplicationStore } from '../../store/applications'
import AppButton from '../ui/AppButton.vue'
import { t, type MessageKey } from '../../i18n'

const props = defineProps<{ tracker: ApplicationTracker; now: Date }>()

const applicationStore = useApplicationStore()

const SIDES = [
    {
        value: 'pro',
        heading: 'application.prosConsSection.pros',
        add: 'application.prosConsSection.addPro',
    },
    {
        value: 'con',
        heading: 'application.prosConsSection.cons',
        add: 'application.prosConsSection.addCon',
    },
] as const satisfies readonly { value: ProConSide; heading: MessageKey; add: MessageKey }[]

const entries = computed(() => applicationStore.prosConsOf(props.tracker, props.now))
const score = computed(() => proConScore(entries.value))
const bySide = computed(() => ({
    pro: entries.value.filter((e) => e.side === 'pro'),
    con: entries.value.filter((e) => e.side === 'con'),
}))

const {
    mode,
    editingId,
    addDraft,
    editDraft,
    busy,
    error,
    changedOutside,
    editEdited,
    reload,
    run,
    startAdding: openAdd,
    startEditing: openEdit,
    cancel,
    submitAdd,
    submitEdit,
} = useListEditor<{ side: ProConSide; fields: ProConDraft }, ProConDraft>({
    editDraftOf: (id) => {
        const item = props.tracker.prosCons.find((p) => p.id === id)
        return item ? proConDraftOf(item) : null
    },
})
/** Nothing listed and no form open. */
const empty = computed(() => !entries.value.length && mode.value.kind === 'idle')
/** The add form as it opened, so an untouched one isn't an edit. */
let addStart = ''
const openDraft = computed(() => addDraft.value?.fields ?? editDraft.value)

function proConDraftOf(item: ApplicationProCon): ProConDraft {
    return { title: item.title, notes: item.notes ?? '', weight: item.weight }
}

function startEditing(item: ApplicationProCon) {
    openEdit(item.id, proConDraftOf(item))
}

function startAdding(side: ProConSide) {
    const draft = newProConDraft()
    addStart = JSON.stringify(draft)
    openAdd({ side, fields: draft })
}

watch(() => props.tracker.id, cancel)

const fieldsOf = (draft: ProConDraft) => ({
    title: draft.title.trim(),
    notes: draft.notes.trim() || null,
    weight: draft.weight,
})

function add() {
    return submitAdd(({ side, fields }) =>
        applicationStore.createApplicationProCon({
            applicationTrackerId: props.tracker.id,
            side,
            ...fieldsOf(fields),
        }),
    )
}

function saveEdit(item: ApplicationProCon) {
    return submitEdit((draft) =>
        applicationStore.updateApplicationProCon(props.tracker.id, {
            id: item.id,
            objectCreated: item.objectCreated,
            objectUpdated: item.objectUpdated,
            objectDeleted: item.objectDeleted,
            side: item.side,
            ...fieldsOf(draft),
        }),
    )
}

const root = useTemplateRef<HTMLElement>('root')

function remove(item: ApplicationProCon, side: ProConSide) {
    return removeRowById(
        root.value,
        item.id,
        async () => {
            const ok = await run(() =>
                applicationStore.deleteApplicationProCon(props.tracker.id, item.id),
            )
            if (ok) cancel()
            return ok
        },
        // Looked up after the render, as the side's Add moves to the header when the section empties.
        () => root.value?.querySelector<HTMLElement>(`[data-focus-fallback="${side}"]`),
    )
}

/** An open form with changes, so the tab treats it as an edit. */
const dirty = computed(() =>
    addDraft.value ? JSON.stringify(addDraft.value.fields) !== addStart : editEdited.value,
)

/** Saves the open form for the tab's leave prompt. True when nothing was open. */
async function save(): Promise<boolean> {
    const open = mode.value
    if (open.kind === 'idle' || !dirty.value) return true
    if (!openDraft.value?.title.trim()) {
        error.value = t('application.prosConsSection.titleRequired')
        return false
    }
    if (open.kind === 'adding') return add()
    const item = props.tracker.prosCons.find((p) => p.id === open.id)
    return item ? saveEdit(item) : false
}

defineExpose({ dirty, save, discard: cancel })
</script>
