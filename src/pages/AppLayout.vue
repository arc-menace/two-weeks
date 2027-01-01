<template>
    <div class="flex min-h-0 w-full flex-1">
        <AppSidebar />
        <!-- Focusable from script only: where focus lands when what held it is removed. -->
        <main ref="main" tabindex="-1" class="min-h-0 min-w-0 flex-1 outline-none">
            <RouterView v-slot="{ Component }">
                <component :is="Component" :key="documentStore.folderSwaps" />
            </RouterView>
        </main>
        <UndoToast />
        <OfferAcceptedDialog />
        <TourLayer />
        <p class="sr-only" aria-live="polite">{{ arrivedAt }}</p>
    </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import OfferAcceptedDialog from '../components/application/OfferAcceptedDialog.vue'
import AppSidebar from '../components/layout/AppSidebar.vue'
import UndoToast from '../components/layout/UndoToast.vue'
import TourLayer from '../components/tour/TourLayer.vue'
import { installFocusRescue } from '../composables/focusRescue'
import { installHistoryNav } from '../composables/historyNav'
import { fadePageIn } from '../composables/pageFade'
import { installShortcuts, useShortcuts } from '../composables/shortcuts'
import { t } from '../i18n'
import { redo, setUndoScope, undo } from '../composables/undo'
import { useDeviceSettingsStore } from '../store/deviceSettings'
import { useDocumentStore } from '../store/documents'
import { useJobSearchStore } from '../store/jobSearches'

const deviceStore = useDeviceSettingsStore()
const documentStore = useDocumentStore()
const jobSearchStore = useJobSearchStore()
const router = useRouter()
const route = useRoute()

useShortcuts({
    'navigation.back': () => router.back(),
    'navigation.forward': () => router.forward(),
    'edit.undo': () => void undo(),
    'edit.redo': () => void redo(),
})

// One history per page, and per job search on the applications page, since each
// search has its own tabs. A company's page is its own path.
const releaseUndoScope = setUndoScope(() =>
    route.path === '/applications'
        ? `/applications:${jobSearchStore.activeJobSearchId ?? ''}`
        : route.path,
)
onBeforeUnmount(releaseUndoScope)

// A route change swaps the page without a load, so a screen reader is told where it landed.
const arrivedAt = ref('')
watch(
    () => route.path,
    async () => {
        const titleKey = route.meta.titleKey
        // Cleared first, so one company's page to another's is read again rather than ignored as unchanged.
        arrivedAt.value = ''
        await nextTick()
        arrivedAt.value = titleKey ? t('pages.appLayout.arrivedAt', { title: t(titleKey) }) : ''
    },
)

const main = useTemplateRef<HTMLElement>('main')

// After the new page has replaced the old. One still behind its outline fades in when it is ready (lazyPage.ts).
watch(
    () => route.path,
    () => {
        if (!main.value?.querySelector('[data-page-cover]')) fadePageIn(main.value)
    },
    { flush: 'post' },
)

const uninstall: (() => void)[] = []
onMounted(() =>
    uninstall.push(
        installShortcuts(() => deviceStore.shortcutBindings),
        installHistoryNav(router),
        // The page, not <body>, so Tab after a delete or a route change carries on in it.
        installFocusRescue(() => main.value),
    ),
)
onBeforeUnmount(() => uninstall.forEach((u) => u()))
</script>
