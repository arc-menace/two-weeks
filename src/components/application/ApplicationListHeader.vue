<template>
    <div
        ref="root"
        class="flex items-center gap-x-page-gap whitespace-nowrap"
        :class="{ 'flex-wrap': compact }"
    >
        <!-- Its own row when compact, so the search box shrinks before the toggle wraps. -->
        <div :class="compact ? 'flex min-w-0 basis-full items-center gap-page-gap' : 'contents'">
            <slot name="before-search" />
            <div
                class="tw-field bg-card flex h-10 min-w-0 items-center gap-2 rounded-lg border-[1px] border-solid px-3"
                :class="[searchClass, { 'shrink-0': !compact }]"
            >
                <IconSearch class="text-ink-faint h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <input
                    ref="searchInput"
                    v-model="filter.query"
                    type="text"
                    autocomplete="off"
                    :aria-label="$t('application.listHeader.searchLabel')"
                    :placeholder="$t('application.listHeader.searchPlaceholder')"
                    class="text-ink placeholder:text-ink-faint min-w-0 flex-1 border-none bg-transparent text-sm outline-none"
                    @keydown.esc="filter.query = ''"
                />
                <button
                    v-if="filter.query"
                    type="button"
                    :aria-label="$t('application.listHeader.clearSearch')"
                    class="text-ink-faint hover:text-ink flex cursor-pointer border-none bg-transparent p-0"
                    @click="filter.query = ''"
                >
                    <IconClear class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
            </div>

            <button
                v-if="compact"
                type="button"
                class="border-line filter-toggle ms-auto flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg border-[1px] border-solid px-3 text-sm"
                :class="filtersOpen ? 'sort-option--active' : 'bg-card text-ink'"
                :aria-expanded="filtersOpen"
                :aria-controls="filtersId"
                @click="toggleFilters"
            >
                <IconGear class="h-3.5 w-3.5" aria-hidden="true" />
                {{ $t('application.listHeader.sortAndFilter') }}
                <IconChevron
                    class="h-2.5 w-2.5 transition-transform"
                    :class="{ 'rotate-180': filtersOpen }"
                    aria-hidden="true"
                />
            </button>
        </div>

        <!-- Only the toggle animates, not the switch between layouts. -->
        <Transition name="expand" :css="animate">
            <div
                v-if="!compact || filtersOpen"
                :id="filtersId"
                class="flex items-center gap-page-gap"
                :class="compact ? 'mt-page-gap basis-full flex-wrap' : 'flex-1'"
            >
                <div class="flex shrink-0 items-center gap-page-gap">
                    <span :id="sortLabelId" class="text-ink-soft shrink-0 text-sm">{{
                        $t('application.listHeader.sortBy')
                    }}</span>
                    <div
                        role="group"
                        :aria-labelledby="sortLabelId"
                        class="border-line bg-card flex h-10 shrink-0 overflow-hidden rounded-lg border-[1px] border-solid"
                    >
                        <button
                            v-for="option in SORTS"
                            :key="option.value"
                            type="button"
                            class="sort-option flex cursor-pointer items-center gap-1 border-none px-3 text-sm"
                            :class="
                                filter.sort === option.value
                                    ? 'sort-option--active'
                                    : 'text-ink-soft'
                            "
                            :aria-pressed="filter.sort === option.value"
                            :title="
                                sortTitle(
                                    option.value,
                                    filter.sort === option.value,
                                    filter.reversed,
                                )
                            "
                            @click="pickSort(option.value)"
                        >
                            {{ $t(option.label) }}
                            <span class="sr-only">{{
                                $t('application.listHeader.sortDirectionNote', {
                                    direction: sortDirection(
                                        option.value,
                                        filter.sort === option.value && filter.reversed,
                                    ),
                                })
                            }}</span>
                            <IconChevron
                                v-if="filter.sort === option.value"
                                class="h-2.5 w-2.5 transition-transform"
                                :class="{ 'rotate-180': filter.reversed }"
                                aria-hidden="true"
                            />
                        </button>
                    </div>
                </div>

                <!-- ms-auto pushes these to the details pane's far edge. -->
                <button
                    type="button"
                    class="border-line filter-toggle ms-auto flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg border-[1px] border-solid px-3 text-sm"
                    :class="filter.favoritesOnly ? 'sort-option--active' : 'bg-card text-ink-soft'"
                    :aria-pressed="filter.favoritesOnly"
                    :title="$t('application.listHeader.favoritesTitle')"
                    @click="filter.favoritesOnly = !filter.favoritesOnly"
                >
                    <IconStar v-if="filter.favoritesOnly" class="h-3.5 w-3.5" aria-hidden="true" />
                    <IconStarEmpty v-else class="h-3.5 w-3.5" aria-hidden="true" />
                    {{ $t('application.listHeader.favorites') }}
                </button>
                <button
                    type="button"
                    class="border-line filter-toggle h-10 shrink-0 cursor-pointer rounded-lg border-[1px] border-solid px-3 text-sm"
                    :class="filter.savedOnly ? 'sort-option--active' : 'bg-card text-ink-soft'"
                    :aria-pressed="filter.savedOnly"
                    :title="$t('application.listHeader.savedOnlyTitle')"
                    @click="filter.savedOnly = !filter.savedOnly"
                >
                    {{ $t('application.listHeader.savedOnly') }}
                </button>
                <button
                    type="button"
                    class="tw-field bg-card text-ink flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg border-[1px] border-solid px-3 text-sm"
                    :popovertarget="popoverId"
                    :style="{ anchorName }"
                >
                    {{ $t('application.listHeader.statuses') }}
                    <span class="text-ink-soft"
                        >·
                        {{
                            $t('application.listHeader.selected', {
                                count: formatNumber(selectedCount),
                            })
                        }}</span
                    >
                    <IconChevron class="text-ink-faint h-2.5 w-2.5" aria-hidden="true" />
                </button>
                <AnchoredPopover :id="popoverId" :anchor="anchorName" class="w-60">
                    <ul class="m-0 flex list-none flex-col p-0">
                        <li v-for="option in statusOptions" :key="option.key">
                            <label
                                class="status-row flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm"
                            >
                                <input
                                    type="checkbox"
                                    class="accent-brand-500"
                                    :checked="
                                        !isKeyExcluded(filter.statuses, option.key, option.ended)
                                    "
                                    @change="flipStatus(option)"
                                />
                                <component
                                    :is="iconComponent(option.icon)"
                                    v-if="iconComponent(option.icon)"
                                    class="h-3.5 w-3.5 shrink-0"
                                    :style="{
                                        color: statusShade(option.color ?? DEFAULT_STATUS_COLOR),
                                    }"
                                    aria-hidden="true"
                                />
                                <span
                                    v-else
                                    class="mx-[3px] h-2 w-2 shrink-0 rounded-full"
                                    :style="{
                                        background: statusShade(
                                            option.color ?? DEFAULT_STATUS_COLOR,
                                        ),
                                    }"
                                    aria-hidden="true"
                                ></span>
                                <span class="truncate">{{ option.status }}</span>
                            </label>
                        </li>
                    </ul>
                    <div
                        class="border-line mt-2 flex justify-between border-0 border-t-[1px] border-solid pt-2"
                    >
                        <AppButton
                            variant="text"
                            size="small"
                            @click="filter.statuses = showAllStatuses()"
                        >
                            {{ $t('application.listHeader.showAll') }}
                        </AppButton>
                        <AppButton variant="text" size="small" @click="resetStatuses">{{
                            $t('application.listHeader.default')
                        }}</AppButton>
                    </div>
                </AnchoredPopover>
            </div>
        </Transition>
    </div>
</template>

<script setup lang="ts">
// Search, sort, the skill chip, the favorites and saved-only toggles and status filter for the applications list. Edits the store's
// filter in place; the list reads it. When the row doesn't fit, the filters move to a
// second row behind a toggle and the search box stays.
import {
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    useId,
    useTemplateRef,
    watch,
} from 'vue'

import IconChevron from '../../assets/icons/chevron-down.svg?component'
import IconGear from '../../assets/icons/gear.svg?component'
import IconSearch from '../../assets/icons/magnifying-glass.svg?component'
import IconStar from '../../assets/icons/star.svg?component'
import IconStarEmpty from '../../assets/icons/star-empty.svg?component'
import IconClear from '../../assets/icons/xmark.svg?component'
import {
    currentStatus,
    defaultStatusFilter,
    isKeyExcluded,
    showAllStatuses,
    sortDirection,
    sortTitle,
    statusKey,
    toggleStatus,
    type ApplicationSort,
} from '../../composables/applicationFilter'
import { iconComponent } from '../../composables/icons'
import AnchoredPopover from '../ui/AnchoredPopover.vue'
import { formatNumber, type MessageKey } from '../../i18n'
import { statusShade } from '../../composables/statusColor'
import { canBeCurrent, DEFAULT_STATUS_COLOR, endedByCompany } from '../../shared/applicationStatus'
import { useUserStore } from '../../store/user'
import { useSettingsStore } from '../../store/settings'
import { useApplicationStore } from '../../store/applications'
import AppButton from '../ui/AppButton.vue'

withDefaults(
    defineProps<{
        /** Sizes the search box, so it can line up with the cards under it. */
        searchClass?: string | string[]
    }>(),
    { searchClass: 'flex-1' },
)

const SORTS: { value: ApplicationSort; label: MessageKey }[] = [
    { value: 'updated', label: 'application.listHeader.sorts.updated' },
    { value: 'pay', label: 'application.listHeader.sorts.pay' },
    { value: 'upcoming', label: 'application.listHeader.sorts.upcoming' },
    { value: 'prosCons', label: 'application.listHeader.sorts.prosCons' },
]

const userStore = useUserStore()
const settingsStore = useSettingsStore()
const applicationStore = useApplicationStore()
const filter = applicationStore.applicationFilter

const id = useId()
const popoverId = `status-filter-${id}`
const anchorName = `--status-filter-${id}`
const sortLabelId = `sort-label-${id}`
const filtersId = `list-filters-${id}`

const root = useTemplateRef<HTMLElement>('root')
const searchInput = useTemplateRef<HTMLInputElement>('searchInput')
const compact = ref(false)
const filtersOpen = ref(false)
const animate = ref(false)
/** The full row's width when it last overflowed, to know when it fits again. */
let fullWidth = 0

/** Nothing in the full row shrinks, so it overflowing is the cue to go compact. */
function fit() {
    const el = root.value
    if (!el) return
    if (!compact.value) {
        if (el.scrollWidth <= el.clientWidth) return
        fullWidth = el.scrollWidth
        animate.value = false
        compact.value = true
    } else if (el.clientWidth >= fullWidth) {
        animate.value = false
        compact.value = false
        filtersOpen.value = false
        // The filters may have grown while hidden.
        void nextTick(fit)
    }
}

function toggleFilters() {
    animate.value = true
    filtersOpen.value = !filtersOpen.value
}

function focusSearch() {
    searchInput.value?.focus()
    searchInput.value?.select()
}

defineExpose({ focusSearch })

const observer = new ResizeObserver(fit)
onMounted(() => root.value && observer.observe(root.value))
onBeforeUnmount(() => observer.disconnect())
// The status count and the active sort's chevron change the row's width.
watch(
    () => [filter.sort, filter.statuses],
    () => void nextTick(fit),
)

/** Clicking the active sort flips its direction. */
function pickSort(sort: ApplicationSort) {
    if (filter.sort === sort) filter.reversed = !filter.reversed
    else {
        filter.sort = sort
        filter.reversed = false
    }
}

function flipStatus(option: { key: string; ended: boolean }) {
    filter.statuses = toggleStatus(filter.statuses, option.key, option.ended)
}

function resetStatuses() {
    filter.statuses = defaultStatusFilter()
}

/**
 * The user's options, then any status an application is at that is no longer one.
 * `ended` reads the kinds on the applications at that text, since steps keep the kind
 * they were picked with; the option's kind is the fallback when none is there.
 */
const statusOptions = computed(() => {
    const options = new Map<
        string,
        { key: string; status: string; icon: string | null; color: string | null }
    >()
    const optionEnded = new Map<string, boolean>()
    for (const o of settingsStore.applicationStatusOptions) {
        const key = statusKey(o.status)
        // No application can sit at a follow-up, so its box would filter nothing.
        if (options.has(key) || !canBeCurrent(o.kind)) continue
        options.set(key, { key, status: o.status, icon: o.icon, color: o.color })
        optionEnded.set(key, endedByCompany(o.kind))
    }
    // Any hidden application at a text leaves its box unchecked, so ticking it shows them all.
    const trackerEnded = new Map<string, boolean>()
    const now = new Date()
    for (const tracker of applicationStore.activeApplicationTrackers) {
        const current = currentStatus(tracker, userStore.autoCompleteStatuses, now)
        if (!current) continue
        const key = statusKey(current.status)
        trackerEnded.set(key, (trackerEnded.get(key) ?? false) || endedByCompany(current.kind))
        if (!options.has(key)) {
            options.set(key, {
                key,
                status: current.status,
                icon: current.icon,
                color: current.color,
            })
        }
    }
    return [...options.values()].map((o) => ({
        ...o,
        ended: trackerEnded.get(o.key) ?? optionEnded.get(o.key) ?? false,
    }))
})

const selectedCount = computed(
    () => statusOptions.value.filter((o) => !isKeyExcluded(filter.statuses, o.key, o.ended)).length,
)
</script>

<style scoped>
.expand-enter-active,
.expand-leave-active {
    interpolate-size: allow-keywords;
    overflow: hidden;
    transition:
        height 200ms ease,
        margin-top 200ms ease,
        opacity 200ms ease;
}

.expand-enter-from,
.expand-leave-to {
    height: 0;
    margin-top: 0;
    opacity: 0;
}

.sort-option {
    background: transparent;
    transition: background-color 150ms;
}

.sort-option + .sort-option {
    border-inline-start: 1px solid var(--color-line);
}

.sort-option:hover,
.filter-toggle:not(.sort-option--active):hover {
    background: var(--color-page);
}

.sort-option--active {
    color: var(--color-brand-700);
    background: var(--color-brand-50);
    font-weight: 600;
}

.status-row:hover {
    background: var(--color-page);
}
</style>
