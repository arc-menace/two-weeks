<template>
    <div
        class="flex h-full min-h-0 w-full flex-col ps-page-gap"
        :style="{ '--list-bar-width': `${barWidth}px` }"
    >
        <!-- The page has no visible title; this one is for heading navigation, like Home's. -->
        <h1 class="sr-only">{{ $t('pages.applications.heading') }}</h1>
        <!-- The search box and Add button match the cards, which lose the bar
             gap and any classic scrollbar; the rest of the header starts over
             the details pane. -->
        <ApplicationListHeader
            ref="header"
            class="mt-page-top me-page-gap shrink-0"
            search-class="w-[calc(400px-var(--spacing-bar-gap)-var(--list-bar-width))] me-[calc(var(--spacing-bar-gap)+var(--list-bar-width))]"
        />

        <div class="flex min-h-0 flex-1 gap-page-gap">
            <div
                data-focus-list="applications"
                data-tour="applications-column"
                class="flex h-full w-[400px] shrink-0 flex-col gap-4 pt-page-gap pb-page-gap"
            >
                <!-- The negative margin widens the scroll box leftward into the
                     page gutter and the matching padding puts the cards back
                     where they were, so the card shadows have room to render.
                     Without it the scroll box clips flush with the cards' left
                     edge and cuts the shadow off in a straight line, which
                     makes the rounded corners read as square. The bottom does
                     the same into the gap above the Add button, so the last
                     card's shadow isn't cut off at the end of the scroll. -->
                <div class="relative -mb-4 flex min-h-0 flex-1 flex-col">
                    <div
                        ref="list"
                        class="-ms-page-gap ps-page-gap min-h-0 flex-1 overflow-y-auto pe-bar-gap"
                        data-tour="application-list"
                    >
                        <ApplicationSummaryCardList
                            class="pb-4"
                            @select="onSelect"
                            @import="importing = true"
                        />
                    </div>
                    <!-- Centered over the cards, which stop short of the right edge. -->
                    <ScrollToTopButton
                        :target="list"
                        class="absolute top-2 left-[calc(50%-var(--spacing-bar-gap)/2)] -translate-x-1/2"
                    />
                </div>

                <button
                    type="button"
                    data-tour="applications-add"
                    data-focus-fallback
                    class="me-[calc(var(--spacing-bar-gap)+var(--list-bar-width))] bg-brand-500 text-card rounded-card shadow-card h-[50px] shrink-0 cursor-pointer border-none font-semibold"
                    @click="startAdding"
                >
                    {{ $t('common.add') }}
                </button>
            </div>

            <div
                class="min-h-0 min-w-0 flex-1 pt-page-gap pe-page-gap pb-page-gap"
                data-tour="application-details"
            >
                <ApplicationTabs ref="tabs" />
            </div>
        </div>

        <NewApplicationModal
            v-model="adding"
            @created="(id: string) => onSelect(id, true)"
            @import="importing = true"
        />
        <ImportApplicationsModal v-model="importing" />
        <FinishedSearchDialog ref="finishedSearch" />
    </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import ApplicationListHeader from '../components/application/ApplicationListHeader.vue'
import ApplicationSummaryCardList from '../components/application/ApplicationSummaryCardList.vue'
import ApplicationTabs from '../components/application/ApplicationTabs.vue'
import FinishedSearchDialog from '../components/application/FinishedSearchDialog.vue'
import ImportApplicationsModal from '../components/application/ImportApplicationsModal.vue'
import NewApplicationModal from '../components/application/NewApplicationModal.vue'
import ScrollToTopButton from '../components/ui/ScrollToTopButton.vue'
import { setLeaveGuard } from '../composables/leaveGuard'
import { useShortcuts } from '../composables/shortcuts'
import { useApplicationStore } from '../store/applications'
import { useTabStore } from '../store/tabs'

const applicationStore = useApplicationStore()
const tabStore = useTabStore()
const adding = ref(false)
const importing = ref(false)

const list = useTemplateRef<HTMLElement>('list')
const tabs = useTemplateRef<InstanceType<typeof ApplicationTabs>>('tabs')
const header = useTemplateRef<InstanceType<typeof ApplicationListHeader>>('header')
const finishedSearch = useTemplateRef<InstanceType<typeof FinishedSearchDialog>>('finishedSearch')

const barWidth = ref(0)
const listObserver = new ResizeObserver(() => {
    if (list.value) barWidth.value = list.value.offsetWidth - list.value.clientWidth
})
onMounted(() => list.value && listObserver.observe(list.value))
onBeforeUnmount(() => listObserver.disconnect())

// Arriving from Home's Add button, or asked while here by the tour going back into the dialog.
function takeAddRequest() {
    if (!applicationStore.addRequested) return
    applicationStore.addRequested = false
    void startAdding()
}
onMounted(takeAddRequest)
watch(() => applicationStore.addRequested, takeAddRequest)

// A new search, sort or filter starts the list from the top. Not smooth, since
// typing in the search box changes it on every key.
watch(
    () => applicationStore.applicationFilter,
    () => list.value?.scrollTo({ top: 0 }),
    { deep: true },
)

useShortcuts({
    'applications.add': () => void startAdding(),
    'applications.search': () => void header.value?.focusSearch(),
})

/** A finished search asks first, offering an open one. */
async function startAdding() {
    if (await (finishedSearch.value?.ask() ?? true)) adding.value = true
}

/** The preview tab never has a draft (an edit pins it), so opening asks nothing. */
function onSelect(trackerId: string, pin: boolean) {
    tabStore.openApplicationTracker(trackerId, pin)
}

async function confirmLeave(): Promise<boolean> {
    return (await tabs.value?.confirmAll()) ?? true
}

onBeforeRouteLeave(confirmLeave)
onBeforeUnmount(setLeaveGuard(confirmLeave))
</script>
