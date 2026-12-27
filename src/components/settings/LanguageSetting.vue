<template>
    <SelectField
        id="settings-language"
        :model-value="language"
        :aria-label="$t('pages.settings.language')"
        :dense="dense"
        :options="LANGUAGES"
        @update:model-value="pick"
    />
</template>

<script setup lang="ts">
// The UI language, in Settings and on onboarding's first step. The locale is set once per page, so a
// pick reloads it; a page holding unsaved work asks first, as any reload does.
import { computed } from 'vue'
import { isLocale, uiLocale } from '../../i18n'
import { reloadPage } from '../../composables/reloadPage'
import { LANGUAGES } from '../../shared/language'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import SelectField from '../ui/SelectField.vue'

defineProps<{
    /** SelectField's shorter height, for a row of buttons. */
    dense?: boolean
}>()

const deviceStore = useDeviceSettingsStore()
const language = computed(() => deviceStore.settings?.language ?? uiLocale())

async function pick(value: unknown) {
    if (!isLocale(value) || value === language.value) return
    await deviceStore.updateDeviceSettings({ language: value })
    // After the save, which is what moves main to the language the page starts in
    reloadPage()
}
</script>
