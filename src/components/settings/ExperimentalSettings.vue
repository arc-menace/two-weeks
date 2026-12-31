<template>
    <SettingsGroup
        id="experimental"
        :title="$t('pages.settings.groups.experimental')"
        action-is-switch
    >
        <template #action>
            <ToggleSwitch v-model="enabled" :label="$t('pages.settings.groups.experimental')" />
        </template>

        <!-- No gap: the revealed block's top margin animates with it instead. -->
        <div class="flex flex-col">
            <p class="text-ink-soft text-sm">{{ $t('settings.experimentalSettings.hint') }}</p>
            <Transition name="tw-reveal">
                <div v-if="enabled" class="mt-6 flex flex-col gap-6">
                    <BrowserExtensionSettings />
                    <SafariExtensionSettings v-if="isMac" />
                </div>
            </Transition>
        </div>
    </SettingsGroup>
</template>

<script setup lang="ts">
// The switch only shows and hides settings: what they turned on stays on, since a browser keeps its connection.
import { computed } from 'vue'

import { experimentalFeaturesEnabled } from '../../composables/experimentalFeatures'
import { isMac } from '../../composables/macFullScreen'
import { useSaveStatusStore } from '../../store/saveStatus'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import BrowserExtensionSettings from './BrowserExtensionSettings.vue'
import SafariExtensionSettings from './SafariExtensionSettings.vue'
import SettingsGroup from './SettingsGroup.vue'

// Kept in localStorage, so there is no write to track; it reports one.
const enabled = computed({
    get: () => experimentalFeaturesEnabled.value,
    set: (value: boolean) => {
        experimentalFeaturesEnabled.value = value
        useSaveStatusStore().saved()
    },
})
</script>
