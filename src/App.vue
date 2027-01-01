<template>
    <div class="flex h-dvh flex-col">
        <!-- Stands in for the title bar's drag handle, which main.ts's
             titleBarStyle: 'hidden' removes to let the window match the app
             theme. Present on every route (not just AppLayout) so onboarding
             stays draggable too. Height matches the titleBarOverlay height
             set in main.ts; left unpainted so the page background shows
             through and the strip disappears into the page. Slides up in
             macOS full screen, where the traffic lights are hidden, leaving
             just enough that the top gap matches the other edges. -->
        <div
            ref="titleBar"
            class="flex w-full shrink-0 flex-col justify-end overflow-hidden transition-[height] duration-300 ease-out motion-reduce:transition-none"
            :class="
                stripHidden ? 'h-[calc(var(--spacing-page-gap)_-_var(--spacing-page-top))]' : 'h-8'
            "
            style="-webkit-app-region: drag"
        >
            <!-- Same left margin and width as AppSidebar's nav rail, so the
                 mark sits centered above its icon column even on routes
                 without a sidebar. On macOS the traffic lights own the left,
                 so it moves to the right corner, as far from the edge as the
                 traffic lights sit from the left one. -->
            <div class="flex h-8 w-full shrink-0 gap-2" :class="{ 'flex-row-reverse': isMac }">
                <!-- Hidden, not removed, so the strip keeps its layout while the splash plays its own logo. -->
                <div
                    class="flex flex-none items-center"
                    :class="[
                        isMac ? 'me-3' : 'ms-page-gap w-14 justify-center',
                        { invisible: startup === 'loading' || startup === 'revealing' },
                    ]"
                >
                    <LogoDark v-if="isDark" class="h-[24px] w-[24px]" aria-hidden="true" />
                    <LogoLight v-else class="h-[24px] w-[24px]" aria-hidden="true" />
                </div>
                <BuildTag
                    class="self-center"
                    :class="{ invisible: startup === 'loading' || startup === 'revealing' }"
                />
                <!-- Dev only; see main/app/restartWatch.ts. -->
                <div
                    v-if="restartNeeded"
                    class="text-danger flex items-center"
                    style="-webkit-app-region: no-drag"
                    role="status"
                    :aria-label="$t('app.restartNeeded')"
                    :title="$t('app.restartNeededHint')"
                >
                    <IconTriangleExclamation class="h-4 w-4" aria-hidden="true" />
                </div>
            </div>
        </div>
        <!-- min-h-0 so a page that scrolls internally is bounded by the
             window rather than growing the document. -->
        <!-- Not <main>: AppLayout and OnboardingPage mark their own, so the sidebar's nav sits beside it. -->
        <div class="flex min-h-0 flex-1 flex-col">
            <div
                v-if="startup === 'failed'"
                class="text-danger flex flex-1 items-center justify-center p-6 text-center text-sm"
            >
                {{ $t('app.loadFailed') }}
            </div>
            <SplashScreen
                v-else-if="startup !== 'ready'"
                :ready="startup === 'revealing'"
                @revealed="logoRevealed = true"
                @finished="startup = 'ready'"
            />
            <RouterView v-else />
        </div>
        <DevToolsPanel v-if="DevToolsPanel && startup === 'ready'" />
    </div>
</template>

<script setup lang="ts">
// Applies the effective theme as a data-theme attribute on <html>, which
// index.css's [data-theme='dark'] block reads to flip the color tokens.
import { defineAsyncComponent, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'
import { useEffectiveDark } from './composables/theme'
import { isMac, useMacFullScreen } from './composables/macFullScreen'
import { useAiTraceCollector } from './composables/aiTrace'
import { useUserStore } from './store/user'
import { useAppStore } from './store/app'
import { prefetchPages, router } from './router'
import BuildTag from './components/layout/BuildTag.vue'
import SplashScreen from './components/layout/SplashScreen.vue'
import LogoLight from './assets/logo/logo-light.svg?component'
import LogoDark from './assets/logo/logo-dark.svg?component'
import IconTriangleExclamation from './assets/icons/triangle-exclamation.svg?component'
import { titleBarOverlay } from './shared/themeColors'

// Behind the build flag, so packaged builds drop the panel and its Mod+D listener.
const DevToolsPanel = import.meta.env.DEV
    ? defineAsyncComponent(() => import('./components/dev/DevToolsPanel.vue'))
    : null

const isDark = useEffectiveDark()

// The renderer mounts immediately (see renderer.ts) rather than waiting on
// the store, so SplashScreen plays the logo reveal over a blank page while
// it loads. `revealing` is the store done and the reveal still playing; only
// SplashScreen's `finished` swaps it out for the real UI.
const userStore = useUserStore()
const appStore = useAppStore()
const startup = ref<'loading' | 'revealing' | 'ready' | 'failed'>('loading')

onMounted(async () => {
    try {
        await appStore.initStore()
        // Not accepted terms: onboarding saves those partway, so quitting after
        // that step must still bring the user back. Skipped in dev unless
        // a named profile (`npm start <name>`) asks for it; the Dev page still links to it.
        const redirect = !import.meta.env.DEV || import.meta.env.VITE_TWOWEEKS_ONBOARDING === 'on'
        if (redirect && !userStore.user?.onboardingCompletedAt) {
            await router.replace('/onboarding')
        }
    } catch (err) {
        console.error('[renderer] initial load failed:', err)
        startup.value = 'failed'
        return
    }
    startup.value = 'revealing'
})

// Once the data is in and the logo has stopped moving, so the chunks compete with neither; the hold after is idle.
const logoRevealed = ref(false)
watch(
    () => logoRevealed.value && (startup.value === 'revealing' || startup.value === 'ready'),
    (canPrefetch) => canPrefetch && prefetchPages(),
    { once: true },
)

// The drag strip swallows its own clicks, so dragging the window is replayed
// as a click on it so menus that close on an outside click still do.
const titleBar = useTemplateRef('titleBar')
const stopTitleBarListener = window.api.onWindowWillMove(() => {
    for (const type of ['mousedown', 'click']) {
        titleBar.value?.dispatchEvent(new MouseEvent(type, { bubbles: true }))
    }
    // Native light dismiss ignores a scripted click, so popovers are closed by hand.
    for (const el of document.querySelectorAll<HTMLElement>('[popover="auto"]:popover-open')) {
        el.hidePopover()
    }
})
onUnmounted(stopTitleBarListener)

// AppSidebar shows the logo instead while the strip is hidden.
const stripHidden = useMacFullScreen()

// Read on mount too: a page reload drops the pushed state.
const restartNeeded = ref(false)
if (import.meta.env.DEV) {
    void window.api.isRestartNeeded().then((needed) => (restartNeeded.value = needed))
    onUnmounted(window.api.onRestartNeeded((needed) => (restartNeeded.value = needed)))
}

// The store holds pushes until the first load lands.
const stopDataListener = window.api.onDataChanged((changes) => {
    appStore.applyChanges(changes).catch((err: unknown) => {
        console.error('[renderer] refresh after a change failed:', err)
    })
})
onUnmounted(stopDataListener)

// Here rather than in a chat panel, so a chat is traced before its panel ever opens.
useAiTraceCollector()

watch(
    isDark,
    (dark) => {
        document.documentElement.dataset.theme = dark ? 'dark' : 'light'
        // Keeps the native min/maximize/close overlay in sync with in-app
        // theme toggles and OS-level scheme changes (see composables/theme.ts).
        void window.api.setTitleBarOverlay(titleBarOverlay(dark ? 'dark' : 'light'))
    },
    { immediate: true },
)
</script>
