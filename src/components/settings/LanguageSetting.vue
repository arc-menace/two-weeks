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
// pick reloads it. A reload skips the route guard, so a page with forms to lose passes its question.
import { computed } from 'vue'
import { isLocale, uiLocale } from '../../i18n'
import { reloadPage } from '../../composables/reloadPage'
import { LANGUAGES } from '../../shared/language'
import { showIfFailed } from '../../composables/failureNotice'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import SelectField from '../ui/SelectField.vue'

const props = defineProps<{
    /** SelectField's shorter height, for a row of buttons. */
    dense?: boolean
    /** Asks about unsaved edits; false keeps the language and the page as they are. */
    confirmLeave?: () => Promise<boolean>
}>()

const deviceStore = useDeviceSettingsStore()
const language = computed(() => deviceStore.settings?.language ?? uiLocale())

async function pick(value: unknown) {
    if (!isLocale(value) || value === language.value) return
    if (props.confirmLeave && !(await props.confirmLeave())) return
    // Reloads after the save, which is what moves main to the language the page starts in
    showIfFailed(deviceStore.updateDeviceSettings({ language: value }).then(reloadPage))
}
</script>
