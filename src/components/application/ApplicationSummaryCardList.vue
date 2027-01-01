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
                :size="size"
                :slide="still.has(applicationTracker.id) ? 'open' : slide"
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
                variant="tonal"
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
    shallowRef,
    watch,
    type ComponentPublicInstance,
} from 'vue'
import { SLIDE, type ListSlide } from '../../composables/collapsibleList'
import { ipcErrorMessage } from '../../composables/ipcError'
import { useNow } from '../../composables/now'
import { prefersReducedMotion } from '../../composables/reducedMotion'
import { useShownApplications } from '../../composables/shownApplications'
import { formatNumber, t } from '../../i18n'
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

const visible = useShownApplications(now)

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

// jsdom has no animate.
const canAnimate = 'animate' in HTMLElement.prototype

/** What `ApplicationSummaryCard`'s `shut` keyframes end at: the least a card is tall while the list shuts. */
const LOGO_CARD_HEIGHT = 56

const NONE: ReadonlySet<string> = new Set()

/**
 * The cards that can't come into view while every card is at least `leastHeight` tall: the selected one is
 * held in view, so only those within a window's worth of it can. They skip a resize's animation, which
 * is a layout per card per frame. With no selected card nothing holds the view, so none are skipped.
 */
function farFromSelected(leastHeight: number): ReadonlySet<string> {
    const ids = visible.value.map((tracker) => tracker.id)
    const at = ids.indexOf(tabStore.focusedApplicationTrackerId ?? '')
    if (at < 0) return NONE
    const reach = Math.ceil(window.innerHeight / leastHeight) + 1
    return new Set(ids.filter((_, i) => Math.abs(i - at) > reach))
}

/**
 * The skipped cards above the selected one, as one animation: the first card's margin changes by what
 * they would have together, so the cards in view sit where they did when every card was animated. On the
 * first card, not the list, since a margin between a card in view and the scroll box turns scroll anchoring off.
 */
function animateSkipped(
    far: ReadonlySet<string>,
    margins: (el: HTMLElement) => [number, number],
    timing = SLIDE,
) {
    let from = 0
    let to = 0
    let first: HTMLElement | undefined
    for (const { id } of visible.value) {
        const el = cardEls.get(id)
        // Those above are the start of the list; the ones past the selected card only make it longer.
        if (!el || !far.has(id)) break
        first ??= el
        const [start, end] = margins(el)
        from += start
        to += end
    }
    if (!first || from === to) return undefined
    return first.animate(
        [from, to].map((px) => ({ marginTop: `${px}px` })),
        timing,
    )
}

/** Shutting, the far cards keep their height (and, as `open`, their text's width) until logos replace them. */
const still = shallowRef(NONE)
let shutting: Animation | undefined
watch(
    () => props.slide === 'shut',
    async (shut) => {
        cancelAnimationFrame(frame)
        shutting?.cancel()
        shutting = undefined
        still.value = shut && canAnimate ? farFromSelected(LOGO_CARD_HEIGHT) : NONE
        if (!shut) return
        followSelected()
        if (!still.value.size) return
        // Measured once the near cards have their keyframes, in the same frame, so both start together.
        await nextTick()
        if (props.slide !== 'shut') return
        // Held at its end, as the cards' keyframes are, until the logos replace them.
        shutting = animateSkipped(still.value, (el) => [0, LOGO_CARD_HEIGHT - el.offsetHeight], {
            ...SLIDE,
            fill: 'forwards',
        })
    },
)
onBeforeUnmount(() => {
    cancelAnimationFrame(frame)
    shutting?.cancel()
})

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
        if (to === 'logo' || from === 'logo' || !canAnimate) return
        if (prefersReducedMotion()) return
        // Before the slide's own render, still ahead of a paint, a line can wrap at the width the list is leaving.
        await nextTick()
        // Measured together, before any animation makes the next measure lay out again.
        const ends = new Map(
            [...cardEls].map(([id, el]) => [
                el,
                [heights.get(id) ?? el.offsetHeight, el.offsetHeight] as [number, number],
            ]),
        )
        const far = farFromSelected(Math.min(...[...ends.values()].flat()))
        resizing = [...cardEls]
            .filter(([id]) => !far.has(id))
            .map(([, el]) =>
                el.firstElementChild!.animate(
                    ends.get(el)!.map((px) => ({ height: `${px}px` })),
                    SLIDE,
                ),
            )
        // Already at their new height, so the margin starts at what they lost and gives it back.
        const skipped = animateSkipped(far, (el) => {
            const [was, is] = ends.get(el)!
            return [was - is, 0]
        })
        if (skipped) resizing.push(skipped)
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
