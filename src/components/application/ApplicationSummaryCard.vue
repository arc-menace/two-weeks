<template>
    <!-- The border is always there, transparent until opened, so opening doesn't
         shift the layout. Click opens it as the preview tab; Ctrl/middle-click,
         double-click or a drag opens it pinned. Taken here, not on the title's stretched
         button, since the timeline's positioned parts sit above that. Isolated, so
         the star's z-index stays inside the card and pinned headers cover it. -->
    <div
        class="tw-card-link bg-card rounded-card shadow-card isolate w-full overflow-hidden text-start"
        :class="{ 'tw-shut': slide === 'shut' }"
        draggable="true"
        :style="{ border: `2px solid ${borderColor}` }"
        @click="(e: MouseEvent) => emit('select', applicationTracker.id, e.ctrlKey || e.metaKey)"
        @dblclick="emit('select', applicationTracker.id, true)"
        @mousedown.middle.prevent
        @auxclick.middle="emit('select', applicationTracker.id, true)"
        @dragstart="onDragStart"
        @dragend="endDrag"
    >
        <button
            v-if="size === 'logo'"
            type="button"
            class="tw-card-target flex h-[52px] w-full items-center justify-center"
            :aria-label="collapsedLabel"
            :title="collapsedLabel"
            @keydown.enter.prevent="onKey"
            @keydown.space.prevent="onKey"
        >
            <CompanyLogo v-if="company" :company="company" :size="40" aria-hidden="true" />
            <span
                v-else
                class="bg-paper text-ink-faint flex h-10 w-10 items-center justify-center rounded-lg"
                aria-hidden="true"
            >
                <IconBuilding class="h-5 w-5" />
            </span>
        </button>
        <div
            v-else
            class="tw-contents flex flex-col gap-3 p-(--card-padding)"
            :class="[
                size === 'compact' ? '[--card-padding:12px]' : '[--card-padding:16px]',
                { 'tw-sliding': slide },
            ]"
        >
            <!-- Identity: what the job is, and how much the user wants it. -->
            <div class="flex items-start gap-3">
                <!-- Beside the text rather than inline, so it's big enough to recognise at a glance. -->
                <CompanyLogo v-if="company" :company="company" :size="40" class="tw-logo" />
                <div class="min-w-0 flex-1">
                    <!-- The title on the heading, not the button, so it isn't read again as the button's description. -->
                    <component
                        :is="`h${headingLevel}`"
                        class="trim-cap-top text-base leading-snug font-semibold"
                        :title="jobTitle"
                    >
                        <!-- overflow-clip rather than truncate: hidden would cut off ascenders poking above the trimmed top. -->
                        <button
                            :id="titleId"
                            type="button"
                            class="tw-card-target block w-full overflow-clip text-ellipsis whitespace-nowrap [overflow-clip-margin:0.25em]"
                            :aria-labelledby="`${titleId} ${companyLineId}`"
                            @keydown.enter.prevent="onKey"
                            @keydown.space.prevent="onKey"
                        >
                            {{ jobTitle }}
                        </button>
                    </component>
                    <p :id="companyLineId" class="mt-0.5 flex items-center text-sm text-ink-soft">
                        <!-- One message with the company in a slot, so "via" stays inside its sentence. -->
                        <i18n-t
                            scope="global"
                            :keypath="
                                hirerName
                                    ? 'application.summaryCard.companyViaHirer'
                                    : 'application.summaryCard.company'
                            "
                            tag="span"
                            class="truncate"
                        >
                            <template #company>
                                <span v-if="companyName">{{ companyName }}</span>
                                <span v-else class="italic">{{
                                    $t('application.summaryCard.unknownCompany')
                                }}</span>
                            </template>
                            <template #hirer>{{ hirerName }}</template>
                        </i18n-t>
                    </p>
                    <!-- The pay the application is summarised by: offer, then listing. -->
                    <p v-if="pay" class="mt-1 truncate text-sm">
                        <span v-if="pay.base">{{ pay.base }}</span>
                        <span v-if="pay.base && pay.total" class="text-ink-soft"> · </span>
                        <span v-if="pay.total" class="text-ink-soft">{{ pay.total }}</span>
                        <span v-if="pay.tag" class="ms-1.5 text-xs text-ink-soft">
                            {{ pay.tag }}
                        </span>
                    </p>
                    <!-- Counts, then the weighted score in the details pane's colors. -->
                    <p v-if="size === 'large' && proCon" class="mt-1 text-sm">
                        <span class="text-ink-soft">
                            {{
                                $t(
                                    'application.summaryCard.pros',
                                    { count: formatNumber(proCon.pros) },
                                    proCon.pros,
                                )
                            }}
                            ·
                            {{
                                $t(
                                    'application.summaryCard.cons',
                                    { count: formatNumber(proCon.cons) },
                                    proCon.cons,
                                )
                            }}
                            ·
                        </span>
                        <span
                            class="font-semibold"
                            :class="
                                proCon.score > 0
                                    ? 'text-brand-600'
                                    : proCon.score < 0
                                      ? 'text-danger'
                                      : 'text-ink-soft'
                            "
                            >{{
                                $t('application.summaryCard.score', {
                                    score: signedScore(proCon.score),
                                })
                            }}</span
                        >
                    </p>
                </div>
                <!-- Above the title's stretched button, so it's clicked and reached on its own. -->
                <FavoriteToggle
                    v-if="size === 'large'"
                    :tracker="applicationTracker"
                    class="relative z-10 -mt-1 -me-1"
                />
            </div>

            <!-- Where the application stands, under the text it belongs to.
                 Inert here: the card's own job is to select, and a click that
                 sometimes selects and sometimes completes a step would be a
                 coin toss. Completing happens on the details page. -->
            <ApplicationTimelineSummary
                v-if="size === 'large' && !board && applicationTracker.statuses.length"
                :statuses="applicationTracker.statuses"
                :auto-complete="userStore.autoCompleteStatuses"
            />
        </div>
    </div>
</template>

<script setup lang="ts">
// One application, in the applications page's stack or board and on its company's page.
// Read-only and derived entirely from the tracker it is handed, so the card and
// the details page cannot end up disagreeing about what they show.
import { computed, useId } from 'vue'

import ApplicationTimelineSummary from './ApplicationTimelineSummary.vue'
import CompanyLogo from '../company/CompanyLogo.vue'
import type { CardSize } from './cardSize'
import FavoriteToggle from './FavoriteToggle.vue'
import IconBuilding from '../../assets/icons/building.svg?component'
import type { ListSlide } from '../../composables/collapsibleList'
import { useNow } from '../../composables/now'
import { endDrag, startTabDrag } from '../../composables/tabDrag'
import { formatNumber, t, type MessageKey } from '../../i18n'
import {
    payHeadline,
    summaryCompensation,
    type CompensationSource,
} from '../../shared/compensation'
import { proConCounts, proConScore, signedScore } from '../../shared/prosCons'
import { sameValue } from '../../shared/sameValue'
import { useUserStore } from '../../store/user'
import { useApplicationStore } from '../../store/applications'
import { useCompanyStore } from '../../store/companies'
import { useTabStore } from '../../store/tabs'
import type { ApplicationTracker } from '../../models'

const props = withDefaults(
    defineProps<{
        applicationTracker: ApplicationTracker
        /** Deeper when the cards sit under group headings, so each group's cards nest under it. */
        headingLevel?: 3 | 4
        /** The applications page's list can show less: `compact` stops at the pay, `logo` is only that. */
        size?: CardSize
        /** The list's edge is moving over the cards; `shut` shrinks each one into its logo. */
        slide?: ListSlide
        /** On the board: no timeline, since its column is its status, and no tab to be open in or dragged to. */
        board?: boolean
    }>(),
    { headingLevel: 3, size: 'large', slide: undefined, board: false },
)

const emit = defineEmits<{ select: [trackerId: string, pin: boolean] }>()

const userStore = useUserStore()
const applicationStore = useApplicationStore()
const companyStore = useCompanyStore()
const tabStore = useTabStore()

const titleId = useId()
const companyLineId = useId()

// On keydown, as a native click from Ctrl+Enter isn't reliable; Ctrl/Cmd held pins it.
function onKey(e: KeyboardEvent) {
    emit('select', props.applicationTracker.id, e.ctrlKey || e.metaKey)
}

/** To a tab or pane from the list. On the board the drag is the board's, which hears it bubble. */
function onDragStart(event: DragEvent) {
    if (!props.board) return startTabDrag(event, props.applicationTracker.id)
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

/** Solid for the focused tab, faint for any other open one. */
const borderColor = computed(() => {
    const id = props.applicationTracker.id
    if (props.board) return 'transparent'
    if (tabStore.focusedApplicationTrackerId === id) return 'var(--color-brand-500)'
    if (tabStore.openApplicationTrackerIds.has(id))
        return 'color-mix(in srgb, var(--color-brand-500) 35%, transparent)'
    return 'transparent'
})

const listing = computed(() => props.applicationTracker.jobListing)

const jobTitle = computed(
    () => listing.value.jobTitle.trim() || t('application.summaryCard.untitled'),
)
const company = computed(() => companyStore.companyOf(listing.value.company))
const companyName = computed(() => listing.value.company?.name.trim() ?? '')
/** What the logo alone can't say; reads like the application's tab. */
const collapsedLabel = computed(() =>
    companyName.value
        ? t('application.summaryCard.collapsedLabel', {
              title: jobTitle.value,
              company: companyName.value,
          })
        : jobTitle.value,
)
const hirerName = computed(() => listing.value.hirer?.name.trim() ?? '')

// The shared clock rather than a prop, which redrew every card on each tick; only these two read it.
const now = useNow()

/** The old value when a recompute came out the same, as a tick's nearly always does, so the card isn't redrawn. */
const kept = <T,>(was: T | undefined, next: T) => (sameValue(was, next) ? (was as T) : next)

type ProConLine = { pros: number; cons: number; score: number }

const proCon = computed((was?: ProConLine | null) => {
    const entries = applicationStore.prosConsWeighedOf(props.applicationTracker, now.value)
    return kept(
        was,
        entries.length ? { ...proConCounts(entries), score: proConScore(entries) } : null,
    )
})

const PAY_TAGS: Record<CompensationSource, MessageKey | null> = {
    offer: 'application.summaryCard.offerTag',
    listing: null,
}

const pay = computed((was?: ReturnType<typeof payLine>) => kept(was, payLine()))

function payLine() {
    const summary = summaryCompensation(
        props.applicationTracker,
        userStore.autoCompleteStatuses,
        now.value,
    )
    if (!summary) return null
    const { base, total } = payHeadline(summary.compensation)
    if (!base && !total) return null
    const tag = PAY_TAGS[summary.source]
    return { base, total, tag: tag && t(tag) }
}
</script>

<style scoped>
/* The card follows the list's edge while its text keeps the open list's width, so nothing rewraps.
   4px for the card's border. */
.tw-sliding {
    width: calc(var(--slide-width) - var(--spacing-bar-gap) - var(--list-bar-width, 0px) - 4px);
}

/* Ends exactly as the collapsed card is drawn, so the swap at the end can't be seen. */
.tw-shut,
.tw-shut .tw-logo,
.tw-shut .tw-contents > *,
.tw-shut .tw-contents > :first-child > * {
    /* Not the shorthand: with no name in it, the packaged build's minifier turns it into `animation: none`. */
    animation-duration: 200ms;
    animation-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
    animation-fill-mode: both;
}

.tw-shut {
    interpolate-size: allow-keywords;
    animation-name: shut;
}

.tw-shut .tw-contents > :not(:first-child),
.tw-shut .tw-contents > :first-child > :not(.tw-logo) {
    animation-name: fade;
}

/* From the card's padding to the middle of the 52px button. */
.tw-shut .tw-contents > :first-child > .tw-logo {
    animation-name: logo;
}

@keyframes shut {
    to {
        height: 56px;
    }
}

@keyframes fade {
    to {
        opacity: 0;
    }
}

@keyframes logo {
    to {
        transform: translate(calc(6px - var(--card-padding)), calc(6px - var(--card-padding)));
    }
}
</style>
