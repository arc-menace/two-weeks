<template>
    <!-- The page's row is the @container: from 75rem the groups fit beside search; below
         that they turn into dropdowns instead of wrapping onto rows of their own. -->
    <div class="flex min-w-0 items-center gap-3">
        <div class="hidden items-center gap-3 @min-[75rem]:flex">
            <SegmentedControl
                v-model="show"
                :options="shows"
                :label="$t('company.listControls.show')"
                :class="GROUP"
                segment-class="px-3"
            >
                <template #default="{ option }">
                    {{ option.label }}
                    <span class="text-ink-soft font-normal">{{ counts[option.value] }}</span>
                </template>
            </SegmentedControl>

            <div class="flex items-center gap-2">
                <span :id="sortLabelId" class="text-ink-soft">{{
                    $t('company.listControls.sortBy')
                }}</span>
                <SegmentedControl
                    v-model="sort"
                    :options="sorts"
                    :labelledby="sortLabelId"
                    :class="GROUP"
                    segment-class="px-3"
                />
            </div>
        </div>

        <div class="flex min-w-0 items-center gap-3 @min-[75rem]:hidden">
            <SelectField
                :id="`${sortLabelId}-show`"
                :model-value="show"
                :options="showChoices"
                :aria-label="$t('company.listControls.show')"
                dense
                class="w-52 min-w-0 shrink"
                @update:model-value="show = $event as CompanyShow"
            />
            <SelectField
                :id="`${sortLabelId}-sort`"
                :model-value="sort"
                :options="sortChoices"
                :aria-label="$t('company.listControls.sortBy')"
                dense
                class="w-52 min-w-0 shrink"
                @update:model-value="sort = $event as CompanySort"
            />
        </div>
    </div>
</template>

<script setup lang="ts">
// Which companies the page lists and in what order.
import { computed, useId } from 'vue'

import { t } from '../../i18n'

import type { CompanyShow, CompanySort } from '../../shared/companyList'
import SegmentedControl from '../ui/SegmentedControl.vue'
import SelectField from '../ui/SelectField.vue'
import type { SegmentedOption } from '../ui/segmentedOption'

const props = defineProps<{ counts: Record<CompanyShow, number> }>()

const show = defineModel<CompanyShow>('show', { required: true })
const sort = defineModel<CompanySort>('sort', { required: true })

const sortLabelId = `company-sort-${useId()}`

const GROUP = 'bg-card h-9'

const shows = computed<SegmentedOption<CompanyShow>[]>(() => [
    { value: 'all', label: t('company.listControls.shows.all') },
    { value: 'applied', label: t('company.listControls.shows.applied') },
    { value: 'notApplied', label: t('company.listControls.shows.notApplied') },
])

const sorts = computed<SegmentedOption<CompanySort>[]>(() => [
    {
        value: 'activity',
        label: t('company.listControls.sorts.activity'),
        title: t('company.listControls.sorts.activityTitle'),
    },
    {
        value: 'name',
        label: t('company.listControls.sorts.name'),
        title: t('company.listControls.sorts.nameTitle'),
    },
    {
        value: 'rating',
        label: t('company.listControls.sorts.rating'),
        title: t('company.listControls.sorts.ratingTitle'),
    },
    {
        value: 'openRoles',
        label: t('company.listControls.sorts.openRoles'),
        title: t('company.listControls.sorts.openRolesTitle'),
    },
])

// A select's option can't hold a second color, so the count goes in parentheses, and with
// no "Sort by:" beside it the sort says what it is.
const showChoices = computed(() =>
    shows.value.map((o) => ({
        value: o.value,
        label: t('company.listControls.showOption', {
            label: o.label,
            count: props.counts[o.value],
        }),
    })),
)
const sortChoices = computed(() =>
    sorts.value.map((o) => ({
        value: o.value,
        label: t('company.listControls.sortOption', { label: o.label }),
    })),
)
</script>
