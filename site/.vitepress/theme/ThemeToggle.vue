<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { useText } from '../i18n'
import { track } from './analytics'
import FaIcon from './home/FaIcon.vue'
import { applyTheme, THEME_STORAGE_KEY, themeChoice } from './themeChoice'

// `labelled` shows the action beside the icon, for the phone's menu.
defineProps<{ labelled?: boolean }>()
const { t } = useText()

// Holds no state of its own: the theme is `data-theme` on <html>, and CSS picks the icon and
// the label from it, so the prerendered button is right in either theme with nothing to hydrate.
function toggle() {
    const system = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    const shown = themeChoice(document.documentElement.dataset.theme ?? null) ?? system
    const target = shown === 'dark' ? 'light' : 'dark'
    // Going back to what the OS shows undoes the override; storing it would pin the page
    // against the OS's next change.
    const choice = target === system ? null : target
    applyTheme(choice)
    track('theme-toggle', { theme: target })
    try {
        if (choice) localStorage.setItem(THEME_STORAGE_KEY, choice)
        else localStorage.removeItem(THEME_STORAGE_KEY)
    } catch {
        // Private windows can refuse storage; the choice still holds for this page.
    }
}

// Another tab changed the choice (a null key is storage being cleared).
function onStorage(event: StorageEvent) {
    if (event.key !== null && event.key !== THEME_STORAGE_KEY) return
    applyTheme(themeChoice(event.key === null ? null : event.newValue))
}

onMounted(() => addEventListener('storage', onStorage))
onUnmounted(() => removeEventListener('storage', onStorage))
</script>

<template>
    <button type="button" class="theme-toggle" :class="{ labelled }" @click="toggle">
        <!-- Both actions are in the markup and CSS hides the one that doesn't apply. -->
        <span class="only-light">
            <FaIcon name="moon" /><span :class="{ 'visually-hidden': !labelled }">{{
                t.layout.darkTheme
            }}</span>
        </span>
        <span class="only-dark">
            <FaIcon name="sun" /><span :class="{ 'visually-hidden': !labelled }">{{
                t.layout.lightTheme
            }}</span>
        </span>
    </button>
</template>
