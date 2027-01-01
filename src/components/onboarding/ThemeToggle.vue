<template>
    <button
        type="button"
        class="border-line bg-card text-ink-soft hover:text-ink flex h-9 w-9 flex-none items-center justify-center rounded-full border-[1px] border-solid transition-colors"
        :aria-label="
            isDark ? $t('onboarding.themeToggle.toLight') : $t('onboarding.themeToggle.toDark')
        "
        @click="toggle"
    >
        <!-- Sun: shown while light, click switches to dark. -->
        <IconSun v-if="!isDark" class="h-[16px] w-[16px]" aria-hidden="true" />
        <!-- Moon: shown while dark, click switches to light. -->
        <IconMoon v-else class="h-[16px] w-[16px]" aria-hidden="true" />
    </button>
</template>

<script setup lang="ts">
// One click on the welcome step; Settings' ThemeSetting adds System to go back to the OS.
import { useEffectiveDark } from '../../composables/theme'
import { showIfFailed } from '../../composables/failureNotice'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import IconSun from '../../assets/icons/sun.svg?component'
import IconMoon from '../../assets/icons/moon.svg?component'

const deviceStore = useDeviceSettingsStore()
const isDark = useEffectiveDark()

function toggle() {
    showIfFailed(deviceStore.updateDeviceSettings({ theme: isDark.value ? 'light' : 'dark' }))
}
</script>
