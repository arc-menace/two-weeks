<template>
    <div
        class="flex h-full min-h-0 w-full flex-col overflow-x-clip ps-page-gap"
        :style="{
            '--list-bar-width': `${barWidth}px`,
            '--list-width': `${LIST_WIDTHS[cardSize]}px`,
            '--search-width': `${LIST_WIDTHS.large}px`,
            '--slide-width': textWidth === null ? undefined : `${textWidth}px`,
        }"
        :class="{ 'tw-bar-leaving': slide === 'shut' }"
    >
        <!-- The page has no visible title; this one is for heading navigation, like Home's. -->
        <h1 class="sr-only">{{ $t('pages.applications.heading') }}</h1>
        <!-- The search box, with the card size before it, and the Add button match the cards,
             which lose the bar gap and any classic scrollbar; the rest of the header starts
             over the details pane. Both hold for large cards, since the search box has no room
             to follow the smaller ones. -->
        <ApplicationListHeader
            ref="header"
            class="mt-page-top me-page-gap shrink-0"
            :search-class="SEARCH_WIDTH"
        >
            <template #before-search>
                <SelectField
                    id="application-card-size"
                    :model-value="shownSize"
                    :options="sizes"
                    :aria-label="$t('pages.applications.cardSize')"
                    icon-only
                    class="w-14 flex-none"
                    @update:model-value="pickSize($event as CardSize)"
                />
            </template>
        </ApplicationListHeader>

        <!-- The second click of a double-click on a card can land here, once the first has shown the details. -->
        <div
            ref="columns"
            class="flex min-h-0 flex-1 gap-page-gap"
            @dblclick="picked && tabStore.openApplicationTracker(picked, true)"
        >
            <div
                ref="column"
                data-focus-list="applications"
                data-tour="applications-column"
                class="flex h-full flex-col gap-4 pt-page-gap pb-page-gap"
                :class="listWidth"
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
                    <!-- The rail has no scrollbar, which would be a fifth of it. Its room closes with the
                         slide, or the cards would jump by its width. The logos ignore a double-click's
                         second click, which can land on another's. -->
                    <div
                        ref="list"
                        class="-ms-page-gap ps-page-gap min-h-0 flex-1 overflow-y-auto"
                        :class="[
                            collapsed
                                ? '[scrollbar-width:none] pe-[calc(var(--spacing-bar-gap)+var(--list-bar-width))]'
                                : 'pe-bar-gap',
                            { 'pointer-events-none': picked && railed },
                        ]"
                        data-tour="application-list"
                    >
                        <ApplicationSummaryCardList
                            class="pb-4"
                            :size="railed ? 'logo' : cardSize"
                            :slide="slide"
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
                    class="me-[calc(var(--spacing-bar-gap)+var(--list-bar-width))] bg-brand-500 text-card rounded-card shadow-card flex h-[50px] shrink-0 cursor-pointer items-center justify-center border-none font-semibold"
                    :aria-label="railed ? $t('common.add') : undefined"
                    :title="railed ? $t('common.add') : undefined"
                    @click="startAdding"
                >
                    <IconPlus v-if="railed" class="h-4 w-4" aria-hidden="true" />
                    <template v-else>{{ $t('common.add') }}</template>
                </button>
            </div>

            <!-- Hidden, not removed, so its tabs keep their drafts. Sliding, it runs off the window's end
                 rather than being squeezed. -->
            <div
                v-show="!listOnly || slideWidth !== null"
                class="min-h-0 flex-1 pt-page-gap pe-page-gap pb-page-gap"
                :class="{
                    'min-w-0': slideWidth === null,
                    'pointer-events-none': slideWidth !== null || picked,
                }"
                :style="slideWidth === null ? undefined : { minWidth: `${MIN_CONTENT_WIDTH}px` }"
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
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import IconLogos from '../assets/icons/grip-vertical.svg?component'
import IconLarge from '../assets/icons/id-card.svg?component'
import IconPlus from '../assets/icons/plus.svg?component'
import IconCompact from '../assets/icons/table-list.svg?component'
import ApplicationListHeader from '../components/application/ApplicationListHeader.vue'
import ApplicationSummaryCardList from '../components/application/ApplicationSummaryCardList.vue'
import ApplicationTabs from '../components/application/ApplicationTabs.vue'
import type { CardSize, TextCardSize } from '../components/application/cardSize'
import FinishedSearchDialog from '../components/application/FinishedSearchDialog.vue'
import ImportApplicationsModal from '../components/application/ImportApplicationsModal.vue'
import NewApplicationModal from '../components/application/NewApplicationModal.vue'
import ScrollToTopButton from '../components/ui/ScrollToTopButton.vue'
import SelectField from '../components/ui/SelectField.vue'
import type { SelectOption } from '../components/ui/selectOption'
import { MIN_CONTENT_WIDTH, useCollapsibleList } from '../composables/collapsibleList'
import { findRow, focusRow } from '../composables/deleteFocus'
import { setLeaveGuard } from '../composables/leaveGuard'
import { persisted } from '../composables/persisted'
import { useShortcuts } from '../composables/shortcuts'
import { t } from '../i18n'
import { useApplicationStore } from '../store/applications'
import { useTabStore } from '../store/tabs'

const applicationStore = useApplicationStore()
const tabStore = useTabStore()
const adding = ref(false)
const importing = ref(false)

const columns = useTemplateRef<HTMLElement>('columns')
const column = useTemplateRef<HTMLElement>('column')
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

/** The cards' column, beside the details. */
const LIST_WIDTHS: Record<TextCardSize, number> = { compact: 280, large: 400 }
const PAGE_GAP = 8

/** The cards' size while the list isn't collapsed to logos, saved apart from whether it is. */
const cardSize = persisted<TextCardSize>('applicationListCardSize', (stored) =>
    stored === 'compact' ? 'compact' : 'large',
)

const collapsedWhenWide = persisted('applicationListCollapsed', (stored) => stored === true)

const { canCollapse, collapsed, listOnly, railed, slide, slideWidth, setCollapsed, showContent } =
    useCollapsibleList({
        row: columns,
        list: column,
        contents: list,
        narrowBelow: () => LIST_WIDTHS[cardSize.value] + PAGE_GAP + MIN_CONTENT_WIDTH,
        collapsedWhenWide,
        canCollapse: () => tabStore.focusedApplicationTrackerId !== null,
        // The card's logo.
        keepFocus: (focused) => {
            const id = focused.closest('[data-focus-row]')?.getAttribute('data-focus-row')
            return () => {
                const row = id ? findRow(list.value, id) : null
                if (row) focusRow(row)
            }
        },
    })
// Also opened by other means than a card: added, imported, or brought back by an undo.
watch(() => tabStore.focusedApplicationTrackerId, showContent)
/** The width the cards' text keeps while sliding: beside the details, the one it opens to, so it is cut short once. */
const textWidth = computed(() =>
    slide.value === 'open' && !listOnly.value ? LIST_WIDTHS[cardSize.value] : slideWidth.value,
)
const listWidth = computed(() => {
    if (listOnly.value) return 'min-w-0 flex-1'
    return collapsed.value
        ? 'w-[calc(3.5rem+var(--spacing-bar-gap))] shrink-0'
        : 'w-(--list-width) shrink-0'
})
// Less the size dropdown's 56px and its gap.
const SEARCH_WIDTH =
    'me-[calc(var(--spacing-bar-gap)+var(--list-bar-width))] w-[calc(var(--search-width)-64px-var(--spacing-bar-gap)-var(--list-bar-width))]'

/** No logos with nothing open, when there is nothing to make room for. */
const sizes = computed<(SelectOption & { value: CardSize })[]>(() => [
    { value: 'large', label: t('pages.applications.cardSizes.large'), icon: IconLarge },
    { value: 'compact', label: t('pages.applications.cardSizes.compact'), icon: IconCompact },
    ...(canCollapse.value
        ? [
              {
                  value: 'logo' as const,
                  label: t('pages.applications.cardSizes.logo'),
                  icon: IconLogos,
              },
          ]
        : []),
])
const shownSize = computed<CardSize>(() => (collapsed.value ? 'logo' : cardSize.value))

function pickSize(size: CardSize) {
    if (size === shownSize.value) return
    if (size === 'logo') return setCollapsed(true)
    setCollapsed(false, () => {
        cardSize.value = size
        // In a narrow window too. Logos there aren't saved, since picking them is the way back to the details.
        collapsedWhenWide.value = false
    })
}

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

/** The card just picked in a list with the page to itself, while a second click would still make a
 *  double-click (Windows' default). */
const DOUBLE_CLICK_MS = 500
const picked = ref<string | null>(null)
let pickedTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(pickedTimer))

/** The preview tab never has a draft (an edit pins it), so opening asks nothing. */
function onSelect(trackerId: string, pin: boolean) {
    if (listOnly.value) {
        picked.value = trackerId
        clearTimeout(pickedTimer)
        pickedTimer = setTimeout(() => (picked.value = null), DOUBLE_CLICK_MS)
    }
    tabStore.openApplicationTracker(trackerId, pin)
    // The watch above misses the application that was open already.
    showContent()
}

async function confirmLeave(): Promise<boolean> {
    return (await tabs.value?.confirmAll()) ?? true
}

onBeforeRouteLeave(confirmLeave)
onBeforeUnmount(setLeaveGuard(confirmLeave))
</script>

<style>
/* Registered so it can be animated. */
@property --list-bar-width {
    syntax: '<length>';
    inherits: true;
    initial-value: 0px;
}

.tw-bar-leaving {
    transition: --list-bar-width 200ms cubic-bezier(0.4, 0, 0.2, 1);
}
</style>
