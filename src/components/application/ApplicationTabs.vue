<template>
    <TabArea
        :layout="tabStore.tabLayout"
        :actions="actions"
        :dirty-ids="dirtyIds"
        :title="title"
        :tooltip="tooltip"
    >
        <template #tab-icon="{ id }">
            <CompanyLogo
                v-if="company(id)"
                :company="company(id)!"
                :size="16"
                class="me-1"
                aria-hidden="true"
            />
            <span
                v-else
                class="bg-paper text-ink-faint me-1 flex h-4 w-4 flex-none items-center justify-center rounded"
                aria-hidden="true"
            >
                <IconBuilding class="h-2.5 w-2.5" />
            </span>
        </template>
        <template #body="{ id }">
            <ApplicationTrackerDetails :ref="detailRef(id)" :tracker-id="id" />
        </template>
        <template #empty>
            <div class="flex h-full items-center justify-center text-center">
                {{ $t('application.tabs.nothingOpen') }}
            </div>
        </template>
    </TabArea>
    <UnsavedChangesDialog ref="unsaved" />
</template>

<script setup lang="ts">
// The applications page's tabs: the shared tab area with a tracker's details in
// each, the layout in the store.
import { computed, onBeforeUnmount, shallowReactive, useTemplateRef, watch } from 'vue'
import IconBuilding from '../../assets/icons/building.svg?component'
import ApplicationTrackerDetails from './ApplicationTrackerDetails.vue'
import CompanyLogo from '../company/CompanyLogo.vue'
import TabArea from '../ui/TabArea.vue'
import type { TabActions } from '../ui/tabActions'
import UnsavedChangesDialog from '../ui/UnsavedChangesDialog.vue'
import { keyedRefs } from '../../composables/keyedRefs'
import { settleEdits } from '../../composables/settleEdits'
import { useShortcuts } from '../../composables/shortcuts'
import { undoBatch } from '../../composables/undo'
import { t } from '../../i18n'
import { useApplicationStore } from '../../store/applications'
import { useCompanyStore } from '../../store/companies'
import { useTabStore } from '../../store/tabs'

type Details = InstanceType<typeof ApplicationTrackerDetails>

const applicationStore = useApplicationStore()
const companyStore = useCompanyStore()
const tabStore = useTabStore()
const layout = computed(() => tabStore.tabLayout)
const focusedId = computed(() => tabStore.focusedApplicationTrackerId)

const unsaved = useTemplateRef<InstanceType<typeof UnsavedChangesDialog>>('unsaved')

const details = shallowReactive(new Map<string, Details>())
const detailRef = keyedRefs(details)

const dirtyIds = computed(() => new Set([...details].filter(([, d]) => d.dirty).map(([id]) => id)))

// An edit pins the preview, so a card click never replaces a tab with a draft.
watch(dirtyIds, (ids) => {
    tabStore.dirtyApplicationTabs = ids
    const preview = layout.value.preview
    if (preview && ids.has(preview)) tabStore.pinApplicationTab(preview)
})

// Not onUnmounted, which can run after the view replacing this one has set its own marks.
onBeforeUnmount(() => {
    tabStore.dirtyApplicationTabs = new Set()
})

function tracker(id: string) {
    return applicationStore.applicationTrackers.find((tr) => tr.id === id)
}

function title(id: string) {
    return tracker(id)?.jobListing.jobTitle.trim() || t('application.tabs.untitled')
}

function company(id: string) {
    return companyStore.companyOf(tracker(id)?.jobListing.company)
}

function tooltip(id: string) {
    const name = company(id)?.name.trim()
    return name ? `${title(id)} — ${name}` : title(id)
}

/** Focuses the tab first, so the prompt is about what the user sees. */
function settle(id: string): Promise<boolean> {
    return settleEdits(details.get(id), title(id), unsaved.value, () =>
        tabStore.focusApplicationTab(id),
    )
}

const actions: TabActions = {
    focus: (id) => tabStore.focusApplicationTab(id),
    async close(id) {
        if (await settle(id)) tabStore.closeApplicationTab(id)
    },
    // One undo reopens them all.
    closeMany: (ids) =>
        undoBatch(async (record) => {
            for (const id of ids) {
                if (!(await settle(id))) return
                tabStore.closeApplicationTab(id, record)
            }
        }),
    pin: (id) => tabStore.pinApplicationTab(id, true),
    unpin: (id) => tabStore.unpinApplicationTab(id),
    move: (id, to) => tabStore.moveApplicationTab(id, to),
    moveGroup: (from, pane, index) => tabStore.moveApplicationTabGroup(from, pane, index),
    createGroup: (id) => tabStore.createApplicationTabGroup(id),
    unsplit: () => tabStore.unsplitApplicationTabPanes(),
    splitRight: (id) => tabStore.splitApplicationTabRight(id),
}

/** Asks about each dirty tab in turn, stopping at the first the user stays on. */
async function confirmAll(): Promise<boolean> {
    for (const id of layout.value.panes.flat(2)) {
        if (!(await settle(id))) return false
    }
    return true
}

useShortcuts({
    'applications.save': () => {
        const d = focusedId.value ? details.get(focusedId.value) : undefined
        if (d?.dirty) void d.save()
    },
})

defineExpose({ confirmAll })
</script>
