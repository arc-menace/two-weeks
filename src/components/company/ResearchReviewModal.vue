<template>
    <dialog
        ref="dialog"
        :aria-labelledby="titleId"
        class="bg-raised text-ink m-auto w-[min(40rem,92vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        @cancel="saving && $event.preventDefault()"
    >
        <form v-if="job && proposal" class="flex flex-col gap-4 p-5" @submit.prevent="save">
            <h2 :id="titleId" class="text-lg font-semibold">
                {{ $t('company.researchReviewModal.title', { name: job.companyName }) }}
            </h2>

            <p v-if="!changes.length && !proposal.notes" class="text-ink-soft text-sm">
                {{ $t('company.researchReviewModal.nothingNew') }}
            </p>

            <section v-if="changes.length" class="flex flex-col gap-2">
                <h3 class="text-ink-soft text-sm font-medium">
                    {{ $t('company.researchReviewModal.changes') }}
                </h3>
                <ul class="m-0 flex max-h-72 list-none flex-col gap-3 overflow-y-auto p-0">
                    <li v-for="change in changes" :key="change.key">
                        <label class="flex items-start gap-2 text-sm">
                            <input
                                v-model="kept[change.key]"
                                type="checkbox"
                                class="accent-brand-500 mt-1"
                            />
                            <span class="flex min-w-0 flex-col gap-0.5">
                                <span>
                                    <!-- me-1: Vue drops the newline between the spans, which ran the label into the value. -->
                                    <span class="text-ink-soft me-1 font-medium">{{
                                        $t('company.researchReviewModal.fieldLabel', {
                                            label: change.label,
                                        })
                                    }}</span>
                                    <template v-if="change.current">
                                        <span class="text-ink-faint line-through">
                                            {{ change.current }}
                                        </span>
                                        &rarr;
                                    </template>
                                    <span class="break-words">{{ change.value }}</span>
                                </span>
                                <span v-if="change.reason" class="text-ink-soft text-xs">
                                    {{ change.reason }}
                                </span>
                                <a
                                    :href="change.source.url"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    class="text-brand-600 truncate text-xs no-underline hover:underline"
                                >
                                    {{ change.source.title }}
                                </a>
                            </span>
                        </label>
                    </li>
                </ul>
            </section>

            <div v-if="proposal.notes" class="flex flex-col gap-1">
                <MarkdownField
                    id="research-notes"
                    v-model="notes"
                    :label="$t('company.researchReviewModal.notes')"
                    label-class="text-sm font-medium"
                    :rows="8"
                    :revision="job.id"
                />
                <span class="text-ink-faint text-xs">
                    {{ $t('company.researchReviewModal.notesHint') }}
                </span>
            </div>

            <details v-if="proposal.sources.length" class="text-sm">
                <summary class="text-ink-soft cursor-pointer">
                    {{
                        $t(
                            'company.researchReviewModal.sources',
                            { count: formatNumber(proposal.sources.length) },
                            proposal.sources.length,
                        )
                    }}
                </summary>
                <ul class="m-0 mt-2 flex list-none flex-col gap-1 p-0">
                    <li v-for="source in proposal.sources" :key="source.url" class="truncate">
                        <a
                            :href="source.url"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="text-brand-600 no-underline hover:underline"
                        >
                            {{ source.title }}
                        </a>
                    </li>
                </ul>
            </details>

            <p v-if="error" role="alert" class="text-danger text-sm">{{ error }}</p>

            <div class="flex items-center gap-2">
                <AppButton variant="text" size="small" :disabled="saving" @click="discard">
                    {{ $t('common.discard') }}
                </AppButton>
                <span class="flex-1"></span>
                <AppButton variant="text" size="small" :disabled="saving" @click="close">
                    {{ $t('company.researchReviewModal.later') }}
                </AppButton>
                <AppButton
                    variant="flat"
                    color="primary"
                    size="small"
                    type="submit"
                    :loading="saving"
                    :disabled="!somethingKept"
                >
                    {{ $t('common.save') }}
                </AppButton>
            </div>
        </form>
    </dialog>
</template>

<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vue'

import MarkdownField from '../ui/MarkdownField.vue'
import { ipcErrorMessage } from '../../composables/ipcError'
import { formatNumber } from '../../i18n'
import { formatRating } from '../../shared/companyRating'
import {
    factName,
    normalizeNotes,
    RESEARCH_FIELD_NAMES,
    type ResearchFieldChange,
    type ReadyResearchJob,
    type ResearchSource,
} from '../../shared/companyResearch'
import { useResearchStore } from '../../store/research'
import AppButton from '../ui/AppButton.vue'

// Names the dialog by its heading; useId since a page can mount more than one.
const titleId = useId()

const emit = defineEmits<{ saved: [] }>()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const researchStore = useResearchStore()

const job = ref<ReadyResearchJob | null>(null)
const proposal = computed(() => job.value?.proposal ?? null)
const kept = ref<Record<string, boolean>>({})
const notes = ref('')
const saving = ref(false)
const error = ref<string | null>(null)

type Change = {
    key: string
    label: string
    current: string | null
    value: string
    reason: string
    source: ResearchSource
}

const fieldText = (change: ResearchFieldChange, value: string | number | null) =>
    value === null ? null : change.field === 'reviewsRating' ? formatRating(value as number) : value

const changes = computed<Change[]>(() => {
    const found = proposal.value
    if (!found) return []
    return [
        ...found.fields.map((f) => ({
            key: `field:${f.field}`,
            label: RESEARCH_FIELD_NAMES[f.field],
            current: fieldText(f, f.current) as string | null,
            value: fieldText(f, f.value) as string,
            reason: f.reason,
            source: f.source,
        })),
        ...found.facts.map((f) => ({
            key: `fact:${f.label}`,
            label: factName(f.label),
            current: f.current,
            value: f.value,
            reason: '',
            source: f.source,
        })),
    ]
})

const somethingKept = computed(
    () => changes.value.some((c) => kept.value[c.key]) || !!normalizeNotes(notes.value),
)

function open(target: ReadyResearchJob) {
    job.value = target
    notes.value = target.proposal.notes ?? ''
    kept.value = Object.fromEntries(changes.value.map((c) => [c.key, true]))
    error.value = null
    dialog.value?.showModal()
}

function close() {
    if (!saving.value) dialog.value?.close()
}

async function discard() {
    error.value = null
    try {
        if (job.value) await researchStore.remove(job.value.id)
    } catch (err) {
        error.value = ipcErrorMessage(err)
        return
    }
    close()
}

async function save() {
    const target = job.value
    const found = proposal.value
    if (!target || !found || saving.value) return
    saving.value = true
    error.value = null
    try {
        await researchStore.save(target.companyId, {
            fields: found.fields.filter((f) => kept.value[`field:${f.field}`]),
            facts: found.facts
                .filter((f) => kept.value[`fact:${f.label}`])
                .map(({ label, value, source }) => ({ label, value, source })),
            notes: normalizeNotes(notes.value),
        })
    } catch (err) {
        error.value = ipcErrorMessage(err)
        return
    } finally {
        saving.value = false
    }
    dialog.value?.close()
    emit('saved')
}

defineExpose({ open })
</script>
