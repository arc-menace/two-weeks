<template>
    <SegmentedControl
        :model-value="view"
        :options="options"
        :label="$t('application.viewSwitch.label')"
        segment-class="flex h-[38px] w-10 items-center justify-center"
        class="bg-card shrink-0"
        @update:model-value="(next: ApplicationsView) => emit('update:view', next)"
    >
        <template #default="{ option }">
            <component :is="ICONS[option.value]" class="h-3.5 w-3.5" aria-hidden="true" />
            <span class="sr-only">{{ option.label }}</span>
        </template>
    </SegmentedControl>
</template>

<script setup lang="ts">
// The applications header's list or board choice. It only asks: the page changes the view once
// the one on screen has settled its unsaved edits.
import { computed, type Component } from 'vue'

import IconList from '../../assets/icons/list-ul.svg?component'
import IconBoard from '../../assets/icons/table-columns.svg?component'
import type { ApplicationsView } from '../../composables/applicationsView'
import { t } from '../../i18n'
import SegmentedControl from '../ui/SegmentedControl.vue'
import type { SegmentedOption } from '../ui/segmentedOption'

defineProps<{ view: ApplicationsView }>()

const emit = defineEmits<{ 'update:view': [view: ApplicationsView] }>()

const ICONS: Record<ApplicationsView, Component> = { list: IconList, board: IconBoard }

const options = computed<SegmentedOption<ApplicationsView>[]>(() =>
    (['list', 'board'] as const).map((value) => {
        const label = t(`application.viewSwitch.${value}`)
        return { value, label, title: label }
    }),
)
</script>
