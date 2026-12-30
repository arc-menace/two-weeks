<template>
    <section
        class="border-line flex flex-col gap-2 self-stretch rounded-xl border-[1px] border-solid px-3 py-2 text-sm"
        :aria-label="$t('resume.claimCheckView.title')"
    >
        <header class="flex items-center gap-2">
            <h3 class="text-sm font-semibold">{{ $t('resume.claimCheckView.title') }}</h3>
            <span class="text-ink-faint min-w-0 flex-1 truncate text-xs">{{
                usageText(usage)
            }}</span>
            <button
                type="button"
                :title="$t('resume.claimCheckView.close')"
                :aria-label="$t('resume.claimCheckView.close')"
                class="text-ink-soft hover:text-ink hover:bg-paper flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-md border-0 bg-transparent transition-colors"
                @click="check.clear()"
            >
                <IconClose class="h-3 w-3" aria-hidden="true" />
            </button>
        </header>

        <p
            v-if="busy === 'checking' || busy === 'answering'"
            class="text-ink-faint m-0 flex items-center gap-2"
            role="status"
        >
            <ProgressRing :size="14" :width="2" class="text-ai-text" aria-hidden="true" />
            {{
                busy === 'checking'
                    ? $t('resume.claimCheckView.checking')
                    : $t('resume.claimCheckView.answering')
            }}
            <AppButton variant="tonal" size="x-small" @click="check.stop()">{{
                $t('resume.claimCheckView.stop')
            }}</AppButton>
        </p>

        <template v-if="claims">
            <p v-if="!claims.length" class="text-ink-soft m-0">
                {{ $t('resume.claimCheckView.allBacked', { checked: checkedCount }) }}
            </p>
            <template v-else>
                <p class="text-ink-soft m-0">
                    {{
                        $t(
                            'resume.claimCheckView.unbacked',
                            { count: claims.length, checked: checkedCount },
                            claims.length,
                        )
                    }}
                </p>
                <ul class="m-0 flex list-none flex-col gap-2 p-0">
                    <li
                        v-for="(claim, i) in claims"
                        :key="i"
                        class="border-line flex flex-col gap-1 border-0 border-t-[1px] border-solid pt-2"
                    >
                        <span class="flex flex-wrap items-baseline gap-x-2">
                            <span class="text-warning text-xs font-semibold">
                                {{ VERDICT_LABELS[claim.verdict] }}
                            </span>
                            <span v-if="claim.line !== null" class="text-ink-faint text-xs">
                                {{ $t('resume.claimCheckView.line', { line: claim.line }) }}
                            </span>
                        </span>
                        <q class="italic">{{ claim.quote }}</q>
                        <span class="text-ink-soft">{{ claim.reason }}</span>
                        <template v-if="claim.question">
                            <label :for="`${uid}-answer-${i}`" class="font-medium">
                                {{ claim.question }}
                            </label>
                            <textarea
                                :id="`${uid}-answer-${i}`"
                                v-model="claim.answer"
                                class="tw-field text-ink placeholder:text-ink-faint bg-card max-h-32 min-w-0 resize-none rounded-lg border-[1px] border-solid px-3 py-1.5 text-sm"
                                style="field-sizing: content; min-height: 2.25rem"
                                :placeholder="$t('resume.claimCheckView.answerPlaceholder')"
                                :maxlength="MAX_CLAIM_ANSWER_CHARS"
                                :disabled="!!busy"
                            ></textarea>
                        </template>
                    </li>
                </ul>
                <div v-if="claims.some((c) => c.question)" class="flex justify-end">
                    <AppButton
                        variant="tonal"
                        size="small"
                        color="ai"
                        :disabled="!!busy || !answered"
                        @click="check.sendAnswers()"
                    >
                        {{ $t('resume.claimCheckView.sendAnswers') }}
                    </AppButton>
                </div>
            </template>
        </template>

        <template v-if="changes.length">
            <h4 class="text-ink-soft m-0 text-xs font-semibold tracking-wide uppercase">
                {{ $t('resume.claimCheckView.proposedHeading') }}
            </h4>
            <p class="text-ink-faint m-0 -mt-1 text-xs">
                {{ $t('resume.claimCheckView.proposedHint') }}
            </p>
            <article
                v-for="(p, i) in changes"
                :key="i"
                class="rounded-lg border-[1px] border-solid p-3"
                :class="editingIndex === i ? 'border-brand-500' : 'border-line'"
            >
                <JournalEntryForm
                    v-if="editingIndex === i && editDraft"
                    v-model="editDraft"
                    :id-prefix="`${uid}-change-${i}`"
                    :save-label="$t('common.done')"
                    @save="finishEdit"
                    @cancel="cancelEdit"
                />
                <template v-else>
                    <label class="text-ink-soft mb-2 flex items-center gap-2 text-xs">
                        <input
                            v-model="p.checked"
                            type="checkbox"
                            class="accent-brand-500"
                            :disabled="!!busy"
                        />
                        {{ changeLabel(p) }}
                    </label>
                    <EntryDraftView :entry="p.change.draft">
                        <template #actions>
                            <AppButton
                                variant="tonal"
                                size="small"
                                :disabled="!!busy || editingIndex !== null"
                                @click="startEdit(i)"
                            >
                                {{ $t('common.edit') }}
                            </AppButton>
                        </template>
                    </EntryDraftView>
                    <TextDiff
                        v-if="descriptionDiff(p)"
                        :before="descriptionDiff(p)!.before"
                        :after="descriptionDiff(p)!.after"
                        class="border-line mt-2 rounded-md border-[1px] border-solid px-3 py-2"
                    />
                </template>
            </article>
            <div class="flex justify-end gap-2">
                <AppButton
                    variant="tonal"
                    size="small"
                    :disabled="!!busy || editingIndex !== null"
                    @click="check.discardChanges()"
                >
                    {{ $t('common.discard') }}
                </AppButton>
                <AppButton
                    variant="flat"
                    color="primary"
                    size="small"
                    :loading="busy === 'saving'"
                    :disabled="!!busy || editingIndex !== null || !changes.some((c) => c.checked)"
                    @click="check.save()"
                >
                    {{ $t('resume.claimCheckView.saveToJournal') }}
                </AppButton>
            </div>
        </template>

        <p v-if="notice" class="text-ink-soft m-0" role="status">{{ notice }}</p>
        <p v-if="error" class="text-danger m-0" role="alert">{{ error }}</p>
    </section>
</template>

<script setup lang="ts">
// "Check claims" in the AI chat (sc-295): what the check flagged, the questions it
// asks, and the journal entries proposed from the answers for the user to save.
import { computed, ref, useId } from 'vue'
import IconClose from '../../assets/icons/close.svg?component'
import { usageText } from '../../composables/aiUsage'
import { VERDICT_LABELS, type ClaimCheck, type ProposedChange } from '../../composables/claimCheck'
import { entryDraftCopy, type EntryDraft } from '../../drafts/journalDraft'
import { t } from '../../i18n'
import { MAX_CLAIM_ANSWER_CHARS } from '../../shared/claimCheck'
import EntryDraftView from '../journal/EntryDraftView.vue'
import JournalEntryForm from '../journal/JournalEntryForm.vue'
import AppButton from '../ui/AppButton.vue'
import ProgressRing from '../ui/ProgressRing.vue'
import TextDiff from '../ui/TextDiff.vue'

const props = defineProps<{ check: ClaimCheck }>()

// A check never changes identity under a view, so its refs can be taken once.
const { claims, checked: checkedCount, changes, busy, error, notice, usage } = props.check

const uid = `claim-check-${useId()}`

const answered = computed(() => !!claims.value?.some((c) => c.question && c.answer.trim()))

/** An update's description as a word diff, since a rewrite there is easy to misread. */
function descriptionDiff(p: ProposedChange) {
    if (p.change.kind !== 'updated') return null
    const before = p.change.original.description ?? ''
    const after = p.change.draft.description
    return before && before !== after ? { before, after } : null
}

/** What a proposal does and where, as one sentence. */
function changeLabel(p: ProposedChange) {
    const isNew = p.change.kind === 'new'
    if (p.owner)
        return isNew
            ? t('resume.claimCheckView.newUnder', { owner: p.owner })
            : t('resume.claimCheckView.changeUnder', { owner: p.owner })
    return isNew ? t('resume.claimCheckView.newOutside') : t('resume.claimCheckView.changeOutside')
}

const editingIndex = ref<number | null>(null)
const editDraft = ref<EntryDraft | null>(null)

function startEdit(index: number) {
    editingIndex.value = index
    editDraft.value = entryDraftCopy(changes.value[index].change.draft)
}

function finishEdit() {
    const index = editingIndex.value
    const draft = editDraft.value
    if (index === null || !draft) return
    const p = changes.value[index]
    if (p) p.change = { ...p.change, draft }
    cancelEdit()
}

function cancelEdit() {
    editingIndex.value = null
    editDraft.value = null
}
</script>
