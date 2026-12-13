<template>
    <form
        class="flex flex-col gap-2"
        :class="{ 'tw-accent-danger': model.side === 'con' }"
        @submit.prevent="submit"
    >
        <div class="flex flex-wrap items-center gap-2">
            <SelectField
                :id="`${id}-side`"
                v-model="model.side"
                :aria-label="$t('settings.proConRuleForm.side')"
                :options="sideOptions"
            />
            <SelectField
                :id="`${id}-type`"
                v-model="model.type"
                :aria-label="$t('settings.proConRuleForm.condition')"
                :options="CONDITION_TYPES"
            />
            <TextField
                v-if="input === 'amount'"
                :id="`${id}-amount`"
                v-model="model.amount"
                :aria-label="$t('settings.proConRuleForm.amount')"
                input-class="w-32"
                :placeholder="$t('settings.proConRuleForm.amountPlaceholder')"
                :suffix="$t('settings.proConRuleForm.amountSuffix')"
            />
            <SelectField
                v-else-if="input === 'kind'"
                :id="`${id}-kind`"
                v-model="model.kind"
                :aria-label="$t('settings.proConRuleForm.kind')"
                :options="ITEM_KINDS"
            />
            <SelectField
                v-else-if="input === 'workplace'"
                :id="`${id}-workplace`"
                v-model="model.workplace"
                :aria-label="$t('settings.proConRuleForm.workplace')"
                :options="WORKPLACE_TYPES"
            />
            <SelectField
                v-else-if="input === 'engagement'"
                :id="`${id}-engagement`"
                v-model="model.engagement"
                :aria-label="$t('settings.proConRuleForm.engagement')"
                :options="ENGAGEMENT_TYPES"
            />
            <SelectField
                v-else-if="input === 'employment'"
                :id="`${id}-employment`"
                v-model="model.employment"
                :aria-label="$t('settings.proConRuleForm.employment')"
                :options="EMPLOYMENT_TYPES"
            />
            <TextField
                v-else-if="input === 'days'"
                :id="`${id}-days`"
                v-model="model.days"
                :aria-label="$t('settings.proConRuleForm.days')"
                type="number"
                :min="1"
                :max="MAX_ONSITE_DAYS"
                input-class="w-20"
                :suffix="$t('settings.proConRuleForm.daysSuffix')"
            />
            <TextField
                v-else-if="input === 'rating'"
                :id="`${id}-rating`"
                v-model="model.rating"
                :aria-label="$t('settings.proConRuleForm.rating')"
                input-class="w-20"
                :placeholder="$t('settings.proConRuleForm.ratingPlaceholder')"
                :suffix="$t('settings.proConRuleForm.ratingSuffix')"
            />
            <TextField
                v-else-if="input === 'text'"
                :id="`${id}-text`"
                v-model="model.text"
                :aria-label="$t('settings.proConRuleForm.location')"
                input-class="w-40"
                :placeholder="$t('settings.proConRuleForm.locationPlaceholder')"
            />
        </div>
        <div class="flex flex-wrap items-center gap-2">
            <TextField
                :id="`${id}-title`"
                v-model="model.title"
                :aria-label="$t('settings.proConRuleForm.title')"
                class="min-w-[10rem] flex-1"
                input-class="w-full"
                :placeholder="titlePlaceholder"
            />
            <WeightPicker v-model="model.weight" />
            <div class="ms-auto flex items-center gap-2">
                <AppButton
                    variant="tonal"
                    :color="model.side === 'con' ? 'error' : 'primary'"
                    size="small"
                    type="submit"
                    :loading="busy"
                    :disabled="!!problem"
                    :title="problem ?? undefined"
                >
                    {{ saveLabel ?? $t('common.save') }}
                </AppButton>
                <AppButton variant="text" size="small" :disabled="busy" @click="emit('cancel')">
                    {{ $t('common.cancel') }}
                </AppButton>
            </div>
        </div>
    </form>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import SelectField from '../ui/SelectField.vue'
import TextField from '../ui/TextField.vue'
import WeightPicker from '../ui/WeightPicker.vue'
import {
    conditionFromDraft,
    conditionInput,
    proConRuleDraftProblem,
    type ProConRuleDraft,
} from '../../drafts/proConDraft'
import {
    EMPLOYMENT_TYPES,
    ENGAGEMENT_TYPES,
    MAX_ONSITE_DAYS,
    WORKPLACE_TYPES,
} from '../../shared/jobListing'
import { CONDITION_TYPES, ITEM_KINDS, describeCondition } from '../../shared/prosCons'
import AppButton from '../ui/AppButton.vue'
import { useApplicationStore } from '../../store/applications'
import { t } from '../../i18n'

/** `saveLabel` defaults to Save. */
defineProps<{ id: string; busy: boolean; saveLabel?: string }>()
const emit = defineEmits<{ save: []; cancel: [] }>()

const model = defineModel<ProConRuleDraft>({ required: true })

const sideOptions = computed(() => [
    { value: 'pro', label: t('settings.proConRuleForm.pro') },
    { value: 'con', label: t('settings.proConRuleForm.con') },
])

const input = computed(() => conditionInput(model.value.type))
const problem = computed(() => proConRuleDraftProblem(model.value))
const applicationStore = useApplicationStore()
const titlePlaceholder = computed(() => {
    const condition = conditionFromDraft(model.value)
    const described = condition && describeCondition(condition, applicationStore.payRuleCurrency)
    return described
        ? t('settings.proConRuleForm.titleWith', { condition: described })
        : t('settings.proConRuleForm.title')
})

function submit() {
    if (!problem.value) emit('save')
}
</script>
