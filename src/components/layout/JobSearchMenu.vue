<template>
    <!-- One button for both states so the circle keeps its size and spot while the rail animates. -->
    <button
        type="button"
        class="group flex h-10 flex-none cursor-pointer items-center gap-2 rounded-full border-none bg-transparent p-0 text-start transition-colors"
        :class="collapsed ? 'w-10' : 'hover:bg-paper w-full pe-2'"
        :aria-label="
            collapsed
                ? active
                    ? $t('layout.jobSearchMenu.buttonLabel', { name: active.name })
                    : $t('layout.jobSearchMenu.buttonLabelNone')
                : undefined
        "
        :title="collapsed ? active?.name : undefined"
        :popovertarget="menuId"
        :style="{ anchorName }"
    >
        <span
            class="bg-brand-50 text-brand-600 group-hover:bg-brand-100 flex h-10 w-10 flex-none items-center justify-center rounded-full transition-colors"
        >
            <component :is="iconFor(active)" class="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <span v-if="!collapsed" class="min-w-0 flex-1">
            <span class="text-ink block truncate text-sm font-semibold">
                {{ active?.name ?? $t('layout.jobSearchMenu.noJobSearch') }}
            </span>
            <span v-if="active" class="text-ink-faint block truncate text-xs">
                {{ formatJobSearchDates(active, now) }}
            </span>
        </span>
        <IconChevronDown
            v-if="!collapsed"
            class="text-ink-faint h-3 w-3 flex-none"
            aria-hidden="true"
        />
    </button>

    <!-- A native popover beside the button: top layer, light dismiss and Escape. The flex
         box is inside it, since a display on the popover itself would show it while closed. -->
    <div
        :id="menuId"
        ref="menu"
        popover="auto"
        class="tw-pop tw-search-menu bg-raised border-line rounded-card shadow-card w-[280px] border-[1px] border-solid p-2"
        :style="{ positionAnchor: anchorName }"
    >
        <div class="flex flex-col">
            <template v-for="group in groups" :key="group.id">
                <p class="text-ink-faint px-2 pt-1 pb-1 text-xs font-semibold">
                    {{ group.label }}
                </p>
                <button
                    v-for="search in group.searches"
                    :key="search.id"
                    type="button"
                    class="group hover:bg-surface flex w-full cursor-pointer items-center gap-3 rounded-lg border-none bg-transparent px-2 py-1.5 text-start"
                    :aria-current="search.id === active?.id ? 'true' : undefined"
                    @click="choose(search.id)"
                >
                    <!-- Both fills are darker than the raised menu in dark mode, so a ring keeps the circle's edge. -->
                    <span
                        class="border-ink-faint/50 group-hover:border-brand-500 flex h-7 w-7 flex-none items-center justify-center rounded-full border-[1px] border-solid transition-colors"
                        :class="
                            search.endDate ? 'bg-card text-ink-soft' : 'bg-brand-50 text-brand-600'
                        "
                    >
                        <component :is="iconFor(search)" class="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span class="min-w-0 flex-1">
                        <span class="text-ink block truncate text-sm">{{ search.name }}</span>
                        <span class="text-ink-faint block truncate text-xs">
                            {{ formatJobSearchDates(search, now) }} ·
                            {{ countLabel(search.id) }}
                        </span>
                    </span>
                    <IconCheck
                        v-if="search.id === active?.id"
                        class="text-brand-600 h-3.5 w-3.5 flex-none"
                        aria-hidden="true"
                    />
                </button>
            </template>

            <div class="border-line my-1.5 border-t [border-top-style:solid]"></div>
            <RouterLink
                to="/settings#job-searches"
                class="text-ink-soft hover:bg-surface hover:text-ink rounded-lg px-2 py-1.5 text-sm no-underline"
                @click="hide"
            >
                {{ $t('layout.jobSearchMenu.manage') }}
            </RouterLink>
        </div>
    </div>
</template>

<script setup lang="ts">
// The sidebar's job search switcher. Switching asks the page on screen first,
// so an application with unsaved edits gets its Save / Discard / Cancel prompt.
import { computed, useId, useTemplateRef } from 'vue'

import IconCheck from '../../assets/icons/check.svg?component'
import IconChevronDown from '../../assets/icons/chevron-down.svg?component'
import { formatJobSearchDates } from '../../composables/eventDate'
import { iconComponent } from '../../composables/icons'
import { confirmLeave } from '../../composables/leaveGuard'
import { formatNumber, t } from '../../i18n'
import type { JobSearch } from '../../models'
import { DEFAULT_JOB_SEARCH_ICON, sortJobSearches } from '../../shared/jobSearch'
import { showIfFailed } from '../../composables/failureNotice'
import { useJobSearchStore } from '../../store/jobSearches'
import { useApplicationStore } from '../../store/applications'

defineProps<{ collapsed: boolean }>()

const jobSearchStore = useJobSearchStore()
const applicationStore = useApplicationStore()
const menuId = useId()
const anchorName = `--${menuId.replace(/[^\w-]/g, '')}`
const menu = useTemplateRef<HTMLElement>('menu')
const now = new Date()

const active = computed(() => jobSearchStore.activeJobSearch)

const groups = computed(() => {
    const sorted = sortJobSearches(jobSearchStore.jobSearches)
    return [
        {
            id: 'ongoing',
            label: t('layout.jobSearchMenu.ongoing'),
            searches: sorted.filter((s) => !s.endDate),
        },
        {
            id: 'finished',
            label: t('layout.jobSearchMenu.finished'),
            searches: sorted.filter((s) => s.endDate),
        },
    ].filter((g) => g.searches.length > 0)
})

function iconFor(search: JobSearch | null) {
    return iconComponent(search?.icon) ?? iconComponent(DEFAULT_JOB_SEARCH_ICON)
}

function countLabel(id: string) {
    const count = applicationStore.applicationCountByJobSearch[id] ?? 0
    return t('layout.jobSearchMenu.applicationCount', { count: formatNumber(count) }, count)
}

// jsdom has no popover API.
function hide() {
    if (menu.value?.matches?.(':popover-open')) menu.value.hidePopover()
}

async function choose(id: string) {
    hide()
    if (id === jobSearchStore.activeJobSearchId) return
    if (await confirmLeave()) showIfFailed(jobSearchStore.setActiveJobSearch(id))
}
</script>

<style scoped>
/* [popover] defaults to centered in the viewport; this pins it beside the button. */
.tw-search-menu {
    inset: auto;
    margin: 0 0 0 8px;
    top: anchor(top);
    left: anchor(right);
    max-height: calc(100vh - 16px);
    overflow: auto;
    position-try-fallbacks: flip-block;
    --tw-pop-x: -8px;
    --tw-pop-y: 0px;
}
</style>
