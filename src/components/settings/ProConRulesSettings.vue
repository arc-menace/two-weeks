<template>
    <section ref="root" data-focus-list class="flex flex-col gap-3">
        <ul class="flex list-none flex-col gap-1 p-0">
            <li
                v-for="rule in settingsStore.proConRules"
                :key="rule.id"
                :data-focus-row="rule.id"
                class="border-line rounded-lg border-[1px] border-solid px-3 py-2"
            >
                <SwapTransition>
                    <div v-if="editingId === rule.id && editDraft">
                        <ChangedOutsideBar v-if="changedOutside" class="mb-2" @reload="reload" />
                        <ProConRuleForm
                            :id="`rule-${rule.id}`"
                            v-model="editDraft"
                            :busy="busy"
                            @save="saveEdit"
                            @cancel="cancel"
                        />
                    </div>
                    <div v-else class="flex items-center gap-3">
                        <span
                            class="w-7 shrink-0 text-sm font-semibold tabular-nums"
                            :class="rule.side === 'pro' ? 'text-brand-600' : 'text-danger'"
                        >
                            {{ rule.side === 'pro' ? '+' : '−' }}{{ rule.weight }}
                        </span>
                        <div class="flex min-w-0 flex-1 flex-col">
                            <span class="truncate text-sm">{{
                                ruleTitle(rule, applicationStore.payRuleCurrency)
                            }}</span>
                            <span v-if="subtitle(rule)" class="text-ink-soft truncate text-xs">
                                {{ subtitle(rule) }}
                            </span>
                        </div>
                        <AppButton
                            variant="tonal"
                            size="small"
                            :disabled="busy"
                            @click="startEditing(rule)"
                        >
                            {{ $t('common.edit') }}
                        </AppButton>
                        <AppButton
                            variant="tonal"
                            size="small"
                            color="error"
                            :disabled="busy"
                            @click="remove(rule.id)"
                        >
                            {{ $t('common.remove') }}
                        </AppButton>
                    </div>
                </SwapTransition>
            </li>
        </ul>

        <p
            v-if="settingsStore.proConRules.length === 0 && !adding"
            class="text-ink-soft text-sm italic"
        >
            {{ $t('settings.proConRulesSettings.empty') }}
        </p>

        <!-- One swap for the form and the button it replaces, so the page below moves once. -->
        <SwapTransition>
            <div v-if="addDraft" class="flex flex-col gap-3">
                <div class="border-line rounded-lg border-[1px] border-dashed px-3 py-2">
                    <ProConRuleForm
                        id="new-rule"
                        v-model="addDraft"
                        :busy="busy"
                        :save-label="$t('common.add')"
                        @save="add"
                        @cancel="cancel"
                    />
                </div>
                <span v-if="error" role="alert" class="text-danger text-sm">{{ error }}</span>
            </div>

            <div v-else class="flex items-center gap-2">
                <AppButton data-focus-fallback variant="tonal" size="small" @click="startAdding">
                    <IconPlus class="me-1.5 h-3 w-3" aria-hidden="true" />
                    {{ $t('settings.proConRulesSettings.addRule') }}
                </AppButton>
                <span v-if="error" role="alert" class="text-danger text-sm">{{ error }}</span>
            </div>
        </SwapTransition>
    </section>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'

import ProConRuleForm from './ProConRuleForm.vue'
import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import SwapTransition from '../ui/SwapTransition.vue'
import IconPlus from '../../assets/icons/plus.svg?component'
import { removeRowById } from '../../composables/deleteFocus'
import { useListEditor } from '../../composables/listEditor'
import {
    newProConRuleDraft,
    proConRuleDraftOf,
    proConRuleDraftProblem,
    proConRuleFromDraft,
    type ProConRuleDraft,
} from '../../drafts/proConDraft'
import type { ProConRule } from '../../models'
import { describeCondition, ruleTitle } from '../../shared/prosCons'
import { useApplicationStore } from '../../store/applications'
import { useSettingsStore } from '../../store/settings'
import AppButton from '../ui/AppButton.vue'
import { t } from '../../i18n'

const settingsStore = useSettingsStore()
const applicationStore = useApplicationStore()

const {
    adding,
    editingId,
    addDraft,
    editDraft,
    busy,
    error,
    changedOutside,
    reload,
    run,
    startAdding: openAdd,
    startEditing: openEdit,
    cancel,
    submitAdd,
    submitEdit,
    askBeforeLeaving,
} = useListEditor<ProConRuleDraft>({
    editDraftOf: (id) => {
        const rule = settingsStore.proConRules.find((r) => r.id === id)
        return rule ? proConRuleDraftOf(rule) : null
    },
})

/** The condition, when a custom title hides it. */
function subtitle(rule: ProConRule) {
    if (!rule.condition) return t('settings.proConRulesSettings.unreadable')
    return rule.title ? describeCondition(rule.condition, applicationStore.payRuleCurrency) : null
}

function startEditing(rule: ProConRule) {
    openEdit(rule.id, proConRuleDraftOf(rule))
}

function startAdding() {
    openAdd(newProConRuleDraft())
}

async function add() {
    const rule = addDraft.value && proConRuleFromDraft(addDraft.value)
    if (!rule) return
    await submitAdd(() => settingsStore.createProConRule(rule))
}

async function saveEdit() {
    if (!editDraft.value || !proConRuleFromDraft(editDraft.value)) return
    // A change from outside can leave the rebased rule incomplete; the form stays open and says why.
    await submitEdit(async (draft, id) => {
        const rule = proConRuleFromDraft(draft)
        if (!rule) throw new Error(proConRuleDraftProblem(draft) ?? undefined)
        await settingsStore.updateProConRule({ ...rule, id })
    })
}

askBeforeLeaving(
    () => (adding.value ? add() : saveEdit()),
    () => {
        const open = addDraft.value ?? editDraft.value
        return open && proConRuleDraftProblem(open)
    },
)

const root = useTemplateRef<HTMLElement>('root')

async function remove(id: string) {
    await removeRowById(root.value, id, () => run(() => settingsStore.deleteProConRule(id)))
}
</script>
