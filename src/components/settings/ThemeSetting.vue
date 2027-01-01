<template>
    <SegmentedControl
        :model-value="theme"
        :options="choices"
        labelledby="settings-theme"
        segment-class="flex items-center gap-1.5 px-3 py-1.5 text-sm"
        @update:model-value="pick"
    >
        <template #default="{ option }">
            <component :is="option.icon" class="h-[14px] w-[14px]" aria-hidden="true" />
            {{ option.label }}
        </template>
    </SegmentedControl>
</template>

<script setup lang="ts">
// Settings' theme picker. Unlike onboarding's toggle it offers System, the only way back to following the OS.
import { computed, type Component } from 'vue'
import { t } from '../../i18n'
import type { Theme } from '../../models'
import { showIfFailed } from '../../composables/failureNotice'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import SegmentedControl from '../ui/SegmentedControl.vue'
import type { SegmentedOption } from '../ui/segmentedOption'
import IconSun from '../../assets/icons/sun.svg?component'
import IconMoon from '../../assets/icons/moon.svg?component'
import IconSystem from '../../assets/icons/circle-half-stroke.svg?component'

const choices = computed((): (SegmentedOption<Theme | null> & { icon: Component })[] => [
    { value: 'light', label: t('settings.themeSetting.light'), icon: IconSun },
    { value: 'dark', label: t('settings.themeSetting.dark'), icon: IconMoon },
    { value: null, label: t('settings.themeSetting.system'), icon: IconSystem },
])

const deviceStore = useDeviceSettingsStore()
const theme = computed(() => deviceStore.settings?.theme ?? null)

function pick(value: Theme | null) {
    if (value === theme.value) return
    showIfFailed(deviceStore.updateDeviceSettings({ theme: value }))
}
</script>
