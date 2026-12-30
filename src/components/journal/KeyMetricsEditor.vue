<template>
    <div class="flex flex-col">
        <span class="text-ink text-sm font-medium">{{
            $t('journal.keyMetricsEditor.heading')
        }}</span>
        <div class="mt-1.5 flex flex-col gap-2">
            <div
                v-for="(metric, index) in model"
                :key="rows.keyOf(metric)"
                :ref="rows.rowRef(metric)"
                class="flex items-center gap-2"
            >
                <input
                    v-model="metric.value"
                    :aria-label="$t('journal.keyMetricsEditor.valueLabel', { n: index + 1 })"
                    class="tw-field text-ink placeholder:text-ink-faint bg-card h-9 w-28 rounded-lg border-[1px] border-solid px-3 text-sm font-semibold transition-colors"
                    :placeholder="$t('journal.keyMetricsEditor.valuePlaceholder')"
                />
                <input
                    v-model="metric.label"
                    :aria-label="$t('journal.keyMetricsEditor.labelLabel', { n: index + 1 })"
                    class="tw-field text-ink placeholder:text-ink-faint bg-card h-9 min-w-0 flex-1 rounded-lg border-[1px] border-solid px-3 text-sm transition-colors"
                    :placeholder="$t('journal.keyMetricsEditor.labelPlaceholder')"
                />
                <AppButton
                    variant="text"
                    size="small"
                    color="error"
                    icon
                    density="comfortable"
                    data-row-control="remove"
                    :aria-label="$t('journal.keyMetricsEditor.remove', { n: index + 1 })"
                    :title="$t('journal.keyMetricsEditor.remove', { n: index + 1 })"
                    @click="rows.removeAt(model, index)"
                >
                    <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                </AppButton>
            </div>
            <AppButton
                ref="add"
                variant="tonal"
                size="small"
                class="self-start"
                @click="model.push({ value: '', label: '' })"
            >
                <IconPlus class="me-1.5 h-3 w-3" aria-hidden="true" />
                {{ $t('journal.keyMetricsEditor.add') }}
            </AppButton>
        </div>
    </div>
</template>

<script setup lang="ts">
// Rows are edited in place; blank rows are dropped by the handler on save.
import { useTemplateRef } from 'vue'
import IconPlus from '../../assets/icons/plus.svg?component'
import IconTrash from '../../assets/icons/trash.svg?component'
import { useEditableRows } from '../../composables/editableRows'
import type { KeyMetric } from '../../models'
import AppButton from '../ui/AppButton.vue'

const model = defineModel<KeyMetric[]>({ required: true })

const add = useTemplateRef<{ $el: HTMLElement }>('add')
const rows = useEditableRows<KeyMetric>(() => add.value?.$el)
</script>
