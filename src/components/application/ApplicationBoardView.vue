<template>
    <!-- The focus list a delete from the modal looks for: the cards are its rows, Add its fallback. -->
    <div data-focus-list="applications" class="flex h-full min-h-0 w-full flex-col ps-page-gap">
        <!-- The search box is as wide as the column under it. -->
        <ApplicationListHeader
            ref="header"
            class="mt-page-top me-page-gap shrink-0"
            search-class="w-72"
            board
        >
            <template #after-search>
                <ApplicationsViewSwitch
                    view="board"
                    @update:view="(next: ApplicationsView) => emit('update:view', next)"
                />
                <button
                    type="button"
                    data-focus-fallback
                    class="bg-brand-500 text-card flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg border-none px-4 text-sm font-semibold"
                    @click="emit('add')"
                >
                    <IconPlus class="h-3.5 w-3.5" aria-hidden="true" />
                    {{ $t('common.add') }}
                </button>
                <BoardZoomControl v-model="zoom" />
                <!-- The way back to the dialog after "Don't ask again". -->
                <ToggleSwitch
                    v-model="askOnDrop"
                    :label="$t('application.boardDrop.askSwitch')"
                    label-side="end"
                    class="shrink-0"
                    :title="$t('application.boardDrop.askSwitchTitle')"
                />
            </template>
        </ApplicationListHeader>

        <!-- A row, so the board stretches to the page's height and its columns scroll inside it. -->
        <div
            data-tour="applications-board"
            class="flex min-h-0 flex-1 pt-page-gap pe-page-gap pb-page-gap"
        >
            <!-- With nothing to put in columns, the list's own empty states and their buttons. -->
            <ApplicationSummaryCardList
                v-if="!applicationStore.activeApplicationTrackers.length"
                class="mx-auto w-full max-w-md"
                @import="emit('import')"
            />
            <ApplicationBoard
                v-else
                v-model:zoom="zoom"
                v-model:quick-drop="quickDrop"
                v-model:column-order="columnOrder"
                class="min-w-0 flex-1"
                @select="open"
            />
        </div>

        <ApplicationDetailsModal ref="modal" />
    </div>
</template>

<script setup lang="ts">
// The applications page as a board: the header over the columns, with an application's details
// in a modal rather than in tabs beside the cards.
import { computed, useTemplateRef } from 'vue'

import IconPlus from '../../assets/icons/plus.svg?component'
import {
    boardColumnOrder,
    boardQuickDrop,
    boardZoom,
    type ApplicationsView,
} from '../../composables/applicationsView'
import { useApplicationStore } from '../../store/applications'
import ApplicationBoard from './ApplicationBoard.vue'
import ApplicationDetailsModal from './ApplicationDetailsModal.vue'
import ApplicationListHeader from './ApplicationListHeader.vue'
import ApplicationSummaryCardList from './ApplicationSummaryCardList.vue'
import ApplicationsViewSwitch from './ApplicationsViewSwitch.vue'
import BoardZoomControl from './BoardZoomControl.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'

const emit = defineEmits<{ add: []; import: []; 'update:view': [view: ApplicationsView] }>()

const applicationStore = useApplicationStore()
const zoom = boardZoom()
const quickDrop = boardQuickDrop()
const columnOrder = boardColumnOrder()
const askOnDrop = computed({
    get: () => !quickDrop.value,
    set: (ask) => (quickDrop.value = !ask),
})

const header = useTemplateRef<InstanceType<typeof ApplicationListHeader>>('header')
const modal = useTemplateRef<InstanceType<typeof ApplicationDetailsModal>>('modal')

function open(trackerId: string) {
    void modal.value?.open(trackerId)
}

/** Settles the open application's unsaved edits and closes it; false when the user stays. */
async function confirmLeave(): Promise<boolean> {
    return (await modal.value?.requestClose()) ?? true
}

defineExpose({ open, confirmLeave, focusSearch: () => header.value?.focusSearch() })
</script>
