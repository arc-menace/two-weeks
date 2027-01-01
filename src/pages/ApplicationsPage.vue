<template>
    <div class="h-full min-h-0 w-full">
        <!-- The page has no visible title; this one is for heading navigation, like Home's. -->
        <h1 class="sr-only">{{ $t('pages.applications.heading') }}</h1>
        <!-- The old view fades out before the new one mounts, so their details never coexist. -->
        <Transition name="tw-view" mode="out-in">
            <ApplicationBoardView
                v-if="onBoard"
                ref="shown"
                @add="startAdding"
                @import="importing = true"
                @update:view="setView"
            />
            <ApplicationListView
                v-else
                ref="shown"
                @add="startAdding"
                @import="importing = true"
                @update:view="setView"
            />
        </Transition>

        <!-- Built when first opened, not with the page, and kept after, so each is built once. -->
        <NewApplicationModal
            v-if="addOpened"
            v-model="adding"
            @created="(id: string) => shown?.open(id, true)"
            @import="importing = true"
        />
        <ImportApplicationsModal v-if="importOpened" v-model="importing" />
        <FinishedSearchDialog ref="finishedSearch" />
    </div>
</template>

<script setup lang="ts">
// The applications of the current job search, as a list beside their details or as a board.
// Only one of the two is mounted, so an application's details never exist twice with one draft
// each; what both need (adding, importing, leaving) lives here.
import {
    computed,
    defineAsyncComponent,
    onBeforeUnmount,
    onMounted,
    ref,
    useTemplateRef,
    watch,
    type Ref,
} from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import ApplicationBoardView from '../components/application/ApplicationBoardView.vue'
import ApplicationListView from '../components/application/ApplicationListView.vue'
import FinishedSearchDialog from '../components/application/FinishedSearchDialog.vue'
import NewApplicationModal from '../components/application/NewApplicationModal.vue'
import { applicationsView, type ApplicationsView } from '../composables/applicationsView'
import { setLeaveGuard } from '../composables/leaveGuard'
import { useShortcuts } from '../composables/shortcuts'
import { demoView } from '../composables/tour/demoMode'
import { useApplicationStore } from '../store/applications'
import { useTabStore } from '../store/tabs'

const applicationStore = useApplicationStore()
const tabStore = useTabStore()
const adding = ref(false)
const importing = ref(false)

// Its own chunk: the wizard is as much code as the page, and most visits never open it.
const ImportApplicationsModal = defineAsyncComponent(
    () => import('../components/application/ImportApplicationsModal.vue'),
)

/** True from the first time `open` is. Set as it changes, so the dialog mounts already open. */
function everOpen(open: Ref<boolean>) {
    const ever = ref(open.value)
    watch(
        open,
        (isOpen) => {
            if (isOpen) ever.value = true
        },
        { flush: 'sync' },
    )
    return ever
}
const addOpened = everOpen(adding)
const importOpened = everOpen(importing)

/** What either view exposes, spelled out since typed lint can't read a .vue's types. */
type View = {
    open: (trackerId: string, pin: boolean) => void
    confirmLeave: () => Promise<boolean>
    focusSearch: () => void
}
const shown = useTemplateRef<View>('shown')
const finishedSearch = useTemplateRef<InstanceType<typeof FinishedSearchDialog>>('finishedSearch')

const view = applicationsView()
// The tour picks the view its stop is on.
const onBoard = computed(() => (demoView.value ?? view.value) === 'board')

/** Unsaved edits are settled first, since the view being left takes its details with it. */
async function setView(next: ApplicationsView) {
    // The tour's view is on screen, so a choice saved now would only show once it ends.
    if (demoView.value) return
    if (next !== view.value && (await confirmLeave())) view.value = next
}

// Arriving from Home's Add button, or asked while here by the tour going back into the dialog.
function takeAddRequest() {
    if (!applicationStore.addRequested) return
    applicationStore.addRequested = false
    void startAdding()
}
onMounted(takeAddRequest)
watch(() => applicationStore.addRequested, takeAddRequest)

// An application asked for from Home or a company page. Its tab is focused by then, which is
// all the list needs; the board has no tab to show, so it opens it.
function takeShowRequest() {
    const id = tabStore.requestedApplicationTrackerId
    if (!id) return
    tabStore.requestedApplicationTrackerId = null
    if (onBoard.value) shown.value?.open(id, false)
}
onMounted(takeShowRequest)
watch(() => tabStore.requestedApplicationTrackerId, takeShowRequest)

useShortcuts({
    'applications.add': () => void startAdding(),
    'applications.search': () => void shown.value?.focusSearch(),
})

/** A finished search asks first, offering an open one. */
async function startAdding() {
    if (await (finishedSearch.value?.ask() ?? true)) adding.value = true
}

async function confirmLeave(): Promise<boolean> {
    return (await shown.value?.confirmLeave()) ?? true
}

onBeforeRouteLeave(confirmLeave)
onBeforeUnmount(setLeaveGuard(confirmLeave))
</script>

<style scoped>
/* A short fade with the new view settling into place. Reduced motion keeps only the fade
   (index.css drops the transform). */
.tw-view-leave-active {
    transition: opacity 120ms ease;
}

.tw-view-enter-active {
    transition:
        opacity 200ms ease,
        transform 200ms cubic-bezier(0.4, 0, 0.2, 1);
    transform-origin: top center;
}

.tw-view-leave-to,
.tw-view-enter-from {
    opacity: 0;
}

.tw-view-enter-from {
    transform: scale(0.985);
}
</style>
