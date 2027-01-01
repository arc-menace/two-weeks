<template>
    <!-- Items stay left-aligned in both states (40px boxes fill the collapsed rail), so icons don't
         slide sideways while the width animates. -->
    <nav
        class="bg-card mt-page-top mb-page-gap ms-page-gap rounded-card shadow-card flex flex-none flex-col gap-2 overflow-hidden p-2 transition-[width] duration-300 ease-in-out"
        :class="collapsed ? 'w-14' : 'w-52'"
    >
        <!-- Stands in for the title strip's logo, which macOS full screen hides. Collapsed, the
             wordmark folds away and the mark centers on the icon column. The mark's solid square
             outweighs its tapering diamond, so a lone mark is nudged right to look centered. -->
        <div
            v-if="fullScreen"
            class="flex min-h-8 w-full flex-none items-center justify-center"
            :class="collapsed ? 'flex-col' : 'gap-2'"
        >
            <AppLogo
                :size="28"
                :wordmark="!collapsed"
                class="transition-transform duration-300"
                :class="{ 'translate-x-px': collapsed }"
            />
            <BuildTag />
        </div>
        <JobSearchMenu :collapsed="collapsed" />
        <SidebarGoal :collapsed="collapsed" />
        <div
            class="border-line my-1 self-stretch border-t [border-top-style:solid]"
            aria-hidden="true"
        ></div>

        <!-- Scrolls when the window is too short for every item. The negative margins reach the card's
             edges, so the scrollbar sits there and the badge's overhang isn't clipped. Collapsed, a
             scrollbar would push the icons out of the rail, so it is hidden. -->
        <div
            class="-m-2 flex min-h-0 flex-1 flex-col gap-2 overflow-x-hidden overflow-y-auto p-2"
            :class="{ '[scrollbar-width:none]': collapsed }"
        >
            <template v-for="item in NAV_ITEMS" :key="item.to">
                <!-- Only once there is something to do; checking and failures show in Settings > About. -->
                <button
                    v-if="item.to === '/settings' && update?.kind === 'ready'"
                    type="button"
                    class="text-brand-500 hover:bg-paper mt-auto flex h-8 flex-none cursor-pointer items-center gap-3 rounded-full border-none bg-transparent ps-[14px] transition-colors"
                    :class="collapsed ? 'w-10' : 'w-full pe-3'"
                    :aria-label="collapsed ? $t('layout.appSidebar.restartToUpdate') : undefined"
                    :title="$t('layout.appSidebar.restartToUpdateTitle')"
                    @click="installUpdate"
                >
                    <IconCircleArrowUp class="h-3 w-3 flex-none" aria-hidden="true" />
                    <span v-if="!collapsed" class="text-xs whitespace-nowrap">{{
                        $t('layout.appSidebar.restartToUpdate')
                    }}</span>
                </button>
                <a
                    v-else-if="item.to === '/settings' && update?.kind === 'available'"
                    :href="update.url"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-brand-500 hover:bg-paper mt-auto flex h-8 flex-none items-center gap-3 rounded-full ps-[14px] no-underline transition-colors"
                    :class="collapsed ? 'w-10' : 'w-full pe-3'"
                    :aria-label="collapsed ? $t('layout.appSidebar.updateAvailable') : undefined"
                    :title="
                        $t('layout.appSidebar.updateAvailableTitle', { version: update.version })
                    "
                >
                    <IconCircleArrowUp class="h-3 w-3 flex-none" aria-hidden="true" />
                    <span v-if="!collapsed" class="text-xs whitespace-nowrap">{{
                        $t('layout.appSidebar.updateAvailable')
                    }}</span>
                </a>
                <button
                    v-if="item.to === '/settings'"
                    type="button"
                    class="text-ink-faint hover:text-ink hover:bg-paper flex h-8 flex-none cursor-pointer items-center gap-3 rounded-full border-none bg-transparent ps-[14px] transition-colors"
                    :class="[collapsed ? 'w-10' : 'w-full pe-3', { 'mt-auto': !updateShown }]"
                    :aria-label="collapsed ? $t('layout.appSidebar.reportBug') : undefined"
                    :title="collapsed ? $t('layout.appSidebar.reportBug') : undefined"
                    aria-haspopup="dialog"
                    @click="bugReport?.open()"
                >
                    <IconBug class="h-3 w-3 flex-none" aria-hidden="true" />
                    <span v-if="!collapsed" class="text-xs whitespace-nowrap">{{
                        $t('layout.appSidebar.reportBug')
                    }}</span>
                </button>

                <!-- Dev builds only; see components/dev/DevToolsPanel.vue. -->
                <button
                    v-if="item.to === '/settings' && isDevBuild"
                    type="button"
                    class="text-ink-faint hover:text-ink hover:bg-paper flex h-8 flex-none cursor-pointer items-center gap-3 rounded-full border-none bg-transparent ps-[14px] transition-colors"
                    :class="collapsed ? 'w-10' : 'w-full pe-3'"
                    :aria-label="collapsed ? $t('layout.appSidebar.devTools') : undefined"
                    :title="
                        $t('layout.appSidebar.devToolsTitle', {
                            binding: formatBinding(DEV_TOOLS_BINDING),
                        })
                    "
                    :aria-pressed="devToolsOpen"
                    @click="devToolsOpen = !devToolsOpen"
                >
                    <IconScrewdriverWrench class="h-3 w-3 flex-none" aria-hidden="true" />
                    <span v-if="!collapsed" class="text-xs whitespace-nowrap">{{
                        $t('layout.appSidebar.devTools')
                    }}</span>
                </button>

                <!-- 11px left pad centres the 18px icon in the 40px collapsed box, so it holds still.
                 Not draggable: a link's native drag lets a click that wobbles pick up the button. -->
                <RouterLink
                    :to="linkTo(item.to)"
                    :data-tour="item.tour"
                    draggable="false"
                    class="group relative flex h-10 flex-none items-center gap-3 rounded-full ps-[11px] no-underline transition-colors duration-200"
                    :class="[
                        collapsed ? 'w-10' : 'w-full pe-3',
                        isCurrent(item.to) ? 'bg-brand-500' : 'hover:bg-brand-500',
                    ]"
                    :aria-label="collapsed || item.badge ? labelFor(item) : undefined"
                    :title="collapsed ? labelFor(item) : undefined"
                >
                    <component
                        :is="item.icon"
                        class="h-[18px] w-[18px] flex-none transition-colors duration-200"
                        :class="
                            isCurrent(item.to)
                                ? 'text-card'
                                : 'text-brand-600 group-hover:text-surface'
                        "
                        aria-hidden="true"
                    />
                    <span
                        v-if="!collapsed"
                        class="flex-1 truncate text-sm font-medium whitespace-nowrap transition-colors duration-200"
                        :class="
                            isCurrent(item.to) ? 'text-card' : 'text-ink group-hover:text-surface'
                        "
                    >
                        {{ item.label }}
                    </span>
                    <!-- Collapsed, the count rides the icon's corner so the 40px box keeps its size. -->
                    <span
                        v-if="item.badge"
                        class="flex-none rounded-full px-1.5 text-xs font-semibold tabular-nums transition-colors duration-200"
                        :class="[
                            collapsed ? 'absolute -top-0.5 -right-0.5 text-[10px]' : '',
                            isCurrent(item.to) && !collapsed
                                ? 'bg-card text-brand-600'
                                : 'bg-brand-100 text-brand-700 group-hover:bg-surface',
                        ]"
                    >
                        {{ item.badge }}
                    </span>
                </RouterLink>
            </template>

            <button
                type="button"
                class="text-ink-faint hover:text-ink hover:bg-paper flex h-8 flex-none cursor-pointer items-center gap-3 rounded-full border-none bg-transparent ps-[14px] transition-colors"
                :class="collapsed ? 'w-10' : 'w-full pe-3'"
                :aria-label="
                    collapsed
                        ? $t('layout.appSidebar.expandSidebar')
                        : $t('layout.appSidebar.collapseSidebar')
                "
                :aria-expanded="!collapsed"
                @click="collapsed = !collapsed"
            >
                <IconChevronDown
                    class="h-3 w-3 flex-none transition-transform duration-300 ease-in-out"
                    :class="collapsed ? '-rotate-90' : 'rotate-90'"
                    aria-hidden="true"
                />
                <span v-if="!collapsed" class="text-xs whitespace-nowrap">{{
                    $t('layout.appSidebar.collapse')
                }}</span>
            </button>
        </div>
        <BugReportDialog ref="bugReport" />
    </nav>
</template>

<script setup lang="ts">
// Expanded by default; the choice is per machine, so it lives in localStorage
// rather than on the user row.
import { computed, ref, useTemplateRef, watch, type Component } from 'vue'
import { useRoute } from 'vue-router'
import { devFeaturesEnabled } from '../../composables/devFeatures'
import { useAppUpdate } from '../../composables/appUpdate'
import { persisted } from '../../composables/persisted'
import { devToolsOpen } from '../../composables/devTools'
import { useMacFullScreen } from '../../composables/macFullScreen'
import { useNeedsAttention } from '../../composables/needsAttention'
import { formatBinding } from '../../composables/shortcuts'
import { formatNumber, t } from '../../i18n'
import { attentionCount } from '../../shared/needsAttention'
import { DEV_TOOLS_BINDING } from '../../shared/shortcuts'
import { useCompanyStore } from '../../store/companies'
import AppLogo from './AppLogo.vue'
import BuildTag from './BuildTag.vue'
import JobSearchMenu from './JobSearchMenu.vue'
import SidebarGoal from './SidebarGoal.vue'
import BugReportDialog from '../support/BugReportDialog.vue'
import IconBug from '../../assets/icons/bug.svg?component'
import IconCircleArrowUp from '../../assets/icons/circle-arrow-up.svg?component'
import IconBook from '../../assets/icons/book.svg?component'
import IconChevronDown from '../../assets/icons/chevron-down.svg?component'
import IconCode from '../../assets/icons/code.svg?component'
import IconFileLines from '../../assets/icons/file-lines.svg?component'
import IconGear from '../../assets/icons/gear.svg?component'
import IconHouse from '../../assets/icons/house.svg?component'
import IconPeopleGroup from '../../assets/icons/people-group.svg?component'
import IconScrewdriverWrench from '../../assets/icons/screwdriver-wrench.svg?component'
import IconTableList from '../../assets/icons/table-list.svg?component'

// Home's badge is what its "Waiting on you" section holds, so it is a reason to open the page.
const attention = useNeedsAttention()

/** `tour` is its `data-tour` anchor, for the guided tour. */
type NavItem = { to: string; label: string; icon: Component; badge?: number; tour?: string }

// Settings is last: it and the report and dev tools buttons above it sit at the bottom of the rail.
const NAV_ITEMS = computed<NavItem[]>(() => [
    {
        to: '/',
        tour: 'nav-home',
        label: t('layout.appSidebar.nav.home'),
        icon: IconHouse,
        badge: attentionCount(attention.value),
    },
    {
        to: '/applications',
        tour: 'nav-applications',
        label: t('layout.appSidebar.nav.applications'),
        icon: IconTableList,
    },
    {
        to: '/companies',
        tour: 'nav-companies',
        label: t('layout.appSidebar.nav.companies'),
        icon: IconPeopleGroup,
    },
    {
        to: '/resumes',
        tour: 'nav-documents',
        label: t('layout.appSidebar.nav.resumes'),
        icon: IconFileLines,
    },
    {
        to: '/journal',
        tour: 'nav-journal',
        label: t('layout.appSidebar.nav.journal'),
        icon: IconBook,
    },
    ...(devFeaturesEnabled.value
        ? [{ to: '/dev', label: t('layout.appSidebar.nav.dev'), icon: IconCode }]
        : []),
    { to: '/settings', label: t('layout.appSidebar.nav.settings'), icon: IconGear },
])

/** The item's accessible name and, collapsed, its tooltip: read aloud, a bare count names nothing. */
function labelFor(item: NavItem) {
    return item.badge
        ? t('layout.appSidebar.waitingOnYou', {
              label: item.label,
              count: formatNumber(item.badge),
          })
        : item.label
}

const isDevBuild = import.meta.env.DEV

const fullScreen = useMacFullScreen()

const bugReport = useTemplateRef<InstanceType<typeof BugReportDialog>>('bugReport')

const { state: update, install: installUpdate } = useAppUpdate()
const updateShown = computed(
    () => update.value?.kind === 'ready' || update.value?.kind === 'available',
)

const COLLAPSED_KEY = 'sidebarCollapsed'

const route = useRoute()
const companyStore = useCompanyStore()

/** Company details count as Companies. */
function isCurrent(to: string) {
    return to === '/' ? route.path === '/' : route.path.startsWith(to)
}

/** The company page left open, so Companies goes back to it. The grid clears it. */
const lastCompanyId = ref<string | null>(null)
watch(
    () => route.path,
    () => {
        if (route.path === '/companies') lastCompanyId.value = null
        else if (route.path.startsWith('/companies/')) lastCompanyId.value = String(route.params.id)
    },
    { immediate: true },
)

/** From inside Companies, the link still goes to the grid. */
function linkTo(to: string) {
    const id = lastCompanyId.value
    if (to !== '/companies' || isCurrent(to) || !id) return to
    return companyStore.companies.some((c) => c.id === id) ? `/companies/${id}` : to
}

const collapsed = persisted(COLLAPSED_KEY, (stored) => stored === true)
</script>
