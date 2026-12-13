<template>
    <div class="flex flex-col gap-6">
        <section class="flex items-center justify-between gap-4">
            <div class="min-w-0">
                <h3 class="text-base font-semibold">
                    {{ $t('settings.dataSettings.importTitle') }}
                </h3>
            </div>
            <AppButton variant="text" size="small" class="shrink-0" @click="importing = true">
                {{ $t('settings.dataSettings.importButton') }}
            </AppButton>
            <ImportApplicationsModal v-model="importing" />
        </section>

        <section class="flex items-start justify-between gap-4">
            <div class="min-w-0">
                <h3 class="text-base font-semibold">
                    {{ $t('settings.dataSettings.purgeTitle') }}
                </h3>
                <p class="text-ink-soft mt-0.5 text-sm">
                    {{ $t('settings.dataSettings.purgeHint') }}
                </p>
                <p v-if="purgeMessage" class="text-ink-soft mt-1 text-sm" role="status">
                    {{ purgeMessage }}
                </p>
            </div>
            <ConfirmButton
                :label="$t('settings.dataSettings.purgeButton')"
                :prompt="$t('settings.dataSettings.purgePrompt')"
                :confirm-label="$t('common.delete')"
                :busy="purging"
                class="mt-1 shrink-0"
                @confirm="purge"
            />
        </section>

        <section class="tw-setting-row flex items-start justify-between gap-4">
            <div class="min-w-0">
                <h3 class="text-base font-semibold">
                    {{ $t('settings.dataSettings.telemetryTitle') }}
                </h3>
                <p class="text-ink-soft mt-0.5 text-sm">{{ $t('shared.telemetry.description') }}</p>
            </div>
            <ToggleSwitch
                v-model="telemetryEnabled"
                :label="$t('settings.dataSettings.telemetryTitle')"
                class="mt-1"
            />
        </section>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import ImportApplicationsModal from '../application/ImportApplicationsModal.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import { ipcErrorMessage } from '../../composables/ipcError'
import AppButton from '../ui/AppButton.vue'
import { formatNumber, t } from '../../i18n'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import { useDeviceSettingsStore } from '../../store/deviceSettings'

const deviceStore = useDeviceSettingsStore()
const telemetryEnabled = computed({
    get: () => deviceStore.settings?.telemetryEnabled ?? false,
    set: (value: boolean) => void deviceStore.updateDeviceSettings({ telemetryEnabled: value }),
})

const importing = ref(false)

const purging = ref(false)
const purgeMessage = ref<string | null>(null)

async function purge() {
    purging.value = true
    try {
        const count = await window.api.purgeAiConversations()
        purgeMessage.value =
            count === 0
                ? t('settings.dataSettings.purgedNone')
                : t('settings.dataSettings.purged', { count: formatNumber(count) }, count)
    } catch (err) {
        purgeMessage.value = t('settings.dataSettings.purgeFailed', { error: ipcErrorMessage(err) })
    } finally {
        purging.value = false
    }
}
</script>
