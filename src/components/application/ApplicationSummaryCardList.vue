<template>
    <div class="flex flex-col gap-3">
        <!-- A filter changes the list out of sight of the search box, so the count is read out. -->
        <p class="sr-only" role="status">{{ matchCount }}</p>
        <div
            v-for="applicationTracker in visible"
            :key="applicationTracker.id"
            :ref="(el) => setCardRef(applicationTracker.id, el)"
            :data-focus-row="applicationTracker.id"
        >
            <ApplicationSummaryCard
                :application-tracker="applicationTracker"
                :now="now"
                :size="size"
                :slide="slide"
                @select="(id: string, pin: boolean) => emit('select', id, pin)"
            />
        </div>

        <div v-if="!jobSearchStore.activeJobSearch" class="py-12 text-center text-sm text-ink-soft">
            <p class="m-0">{{ $t('application.summaryCardList.noJobSearch') }}</p>
            <AppButton
                variant="flat"
                color="primary"
                size="small"
                class="mt-2"
                :loading="starting"
                @click="startSearch"
            >
                {{ $t('application.summaryCardList.startJobSearch') }}
            </AppButton>
            <p v-if="startError" role="alert" class="text-danger mt-2 mb-0">{{ startError }}</p>
        </div>
        <div
            v-else-if="visible.length === 0 && size === 'logo'"
            role="img"
            class="text-ink-faint flex justify-center py-4"
            :aria-label="emptyText"
            :title="emptyText"
        >
            <IconSearch class="h-5 w-5" aria-hidden="true" />
        </div>
        <div v-else-if="visible.length === 0" class="py-12 text-center text-sm text-ink-soft">
            <p class="m-0">{{ emptyText }}</p>
            <AppButton
                v-if="!applicationStore.activeApplicationTrackers.length"
                variant="text"
                size="small"
                class="mt-2"
                @click="emit('import')"
            >
                {{ $t('application.summaryCardList.importSpreadsheet') }}
            </AppButton>
        </div>
    </div>
</template>

<script setup lang="ts">
// The applications page's scrolling stack, limited to the active job search and
// the header's filter, which never moves the tabs. A
// click just reports which tracker was picked, and the list scrolls the
// focused tab's card into view on mount and whenever focus moves, so neither
// returning to the page nor adding an application strands the user's place in a
// long list.
import {
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    watch,
    type ComponentPublicInstance,
} from 'vue'
import { filterApplications } from '../../composables/applicationFilter'
import { SLIDE, type ListSlide } from '../../composables/collapsibleList'
import { ipcErrorMessage } from '../../composables/ipcError'
import { useNow } from '../../composables/now'
import { prefersReducedMotion } from '../../composables/reducedMotion'
import { formatNumber, t } from '../../i18n'
import { useUserStore } from '../../store/user'
import { useApplicationStore } from '../../store/applications'
import { useJobSearchStore } from '../../store/jobSearches'
import { useTabStore } from '../../store/tabs'
import IconSearch from '../../assets/icons/magnifying-glass.svg?component'
import type { CardSize } from './cardSize'
import ApplicationSummaryCard from './ApplicationSummaryCard.vue'
import AppButton from '../ui/AppButton.vue'

const props = withDefaults(
    defineProps<{
        /** `logo` when the list is a rail too narrow for text. */
        size?: CardSize
        slide?: ListSlide
    }>(),
    { size: 'large', slide: undefined },
)

const emit = defineEmits<{ select: [trackerId: string, pin: boolean]; import: [] }>()

const userStore = useUserStore()
const applicationStore = useApplicationStore()
const tabStore = useTabStore()
const jobSearchStore = useJobSearchStore()

const starting = ref(false)
const startError = ref<string | null>(null)

async function startSearch() {
    if (starting.value) return
    starting.value = true
    startError.value = null
    try {
        await jobSearchStore.startJobSearch()
    } catch (err) {
        startError.value = ipcErrorMessage(err)
    } finally {
        starting.value = false
    }
}

// One clock for the whole list, not one per card, so two cards never land on
// opposite sides of a status's event date.
const now = useNow()

const matchCount = computed(() => {
    const total = applicationStore.activeApplicationTrackers.length
    const shown = visible.value.length
    return total && shown !== total
        ? t('application.summaryCardList.matchCount', {
              shown: formatNumber(shown),
              total: formatNumber(total),
          })
        : ''
})

const visible = computed(() =>
    filterApplications(
        applicationStore.activeApplicationTrackers,
        applicationStore.applicationFilter,
        userStore.autoCompleteStatuses,
        now.value,
        (tracker) => applicationStore.prosConsOf(tracker, now.value),
        applicationStore.payCurrency,
    ),
)

const emptyText = computed(() =>
    applicationStore.activeApplicationTrackers.length
        ? t('application.summaryCardList.noMatches')
        : t('application.summaryCardList.noApplications'),
)

const cardEls = new Map<string, HTMLElement>()

function setCardRef(trackerId: string, el: Element | ComponentPublicInstance | null) {
    if (!el) {
        cardEls.delete(trackerId)
        return
    }
    cardEls.set(trackerId, el as HTMLElement)
}

function scrollToSelected() {
    const focusedId = tabStore.focusedApplicationTrackerId
    if (!focusedId) return
    cardEls.get(focusedId)?.scrollIntoView({ block: 'nearest' })
}

onMounted(scrollToSelected)

watch(
    () => [tabStore.focusedApplicationTrackerId, props.size],
    async () => {
        await nextTick()
        scrollToSelected()
    },
)

// The cards shrinking above it would carry the selected one out of view, to jump back at the end.
let frame = 0
function followSelected() {
    scrollToSelected()
    frame = requestAnimationFrame(followSelected)
}
watch(
    () => props.slide === 'shut',
    (shutting) => {
        cancelAnimationFrame(frame)
        if (shutting) followSelected()
    },
)
onBeforeUnmount(() => cancelAnimationFrame(frame))

// Between the two sizes with text each card grows or shrinks to its new height. To and from logos the slide
// covers it.
let resizing: Animation[] = []
watch(
    () => props.size,
    async (to, from) => {
        const heights = new Map([...cardEls].map(([id, el]) => [id, el.offsetHeight]))
        // Cancelled, they never finish, which is what stops the following.
        if (resizing.length) cancelAnimationFrame(frame)
        resizing.forEach((animation) => animation.cancel())
        resizing = []
        await nextTick()
        // jsdom has no animate.
        if (to === 'logo' || from === 'logo' || !('animate' in HTMLElement.prototype)) return
        if (prefersReducedMotion()) return
        // Before the slide's own render, still ahead of a paint, a line can wrap at the width the list is leaving.
        await nextTick()
        // Measured together, before any animation makes the next measure lay out again.
        const changes = [...cardEls].map(([id, el]) => ({
            card: el.firstElementChild!,
            ends: [heights.get(id) ?? el.offsetHeight, el.offsetHeight],
        }))
        resizing = changes.map(({ card, ends }) =>
            card.animate(
                ends.map((px) => ({ height: `${px}px` })),
                SLIDE,
            ),
        )
        const last = resizing.at(-1)
        if (!last) return
        cancelAnimationFrame(frame)
        followSelected()
        last.onfinish = () => {
            cancelAnimationFrame(frame)
            scrollToSelected()
        }
    },
)
</script>
