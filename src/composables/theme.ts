// Shared between App.vue (which applies the effective theme) and onboarding's
// toggle, which flips whichever theme is showing. One listener for the process's lifetime
// rather than one per component — nothing here ever needs to be torn down.
import { computed, ref } from 'vue'
import { effectiveTheme } from '../shared/theme'
import { useDeviceSettingsStore } from '../store/deviceSettings'

const media = window.matchMedia('(prefers-color-scheme: dark)')
const systemPrefersDark = ref(media.matches)
media.addEventListener('change', (e) => {
    systemPrefersDark.value = e.matches
})

/** The theme to render: by main's rule (shared/theme.ts) on the device's choice and the OS
 *  setting, and until the settings load, the theme main opened the window in. */
function useEffectiveTheme() {
    const deviceStore = useDeviceSettingsStore()
    return computed(() => {
        const settings = deviceStore.settings
        if (!settings && window.startupTheme) return window.startupTheme
        return effectiveTheme(settings?.theme ?? null, systemPrefersDark.value)
    })
}

/** True when the app should render dark (see useEffectiveTheme). */
export function useEffectiveDark() {
    const theme = useEffectiveTheme()
    return computed(() => theme.value === 'dark')
}
