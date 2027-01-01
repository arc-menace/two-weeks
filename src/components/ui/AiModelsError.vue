<template>
    <div v-if="deviceStore.aiModelsError" class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p class="text-danger m-0 text-sm" role="alert">{{ deviceStore.aiModelsError }}</p>
        <AppButton variant="tonal" size="small" :loading="checking" @click="retry">
            {{ $t('ui.aiModelsError.tryAgain') }}
        </AppButton>
    </div>
</template>

<script setup lang="ts">
// Stands in for a Model select that would be empty, wherever a model is picked (sc-527).
import { ref } from 'vue'
import AppButton from './AppButton.vue'
import { useDeviceSettingsStore } from '../../store/deviceSettings'

const deviceStore = useDeviceSettingsStore()
const checking = ref(false)

async function retry() {
    checking.value = true
    try {
        await deviceStore.loadAiProviders({ fresh: true })
    } catch (err) {
        console.error('[ai] model listing retry failed:', err)
    } finally {
        checking.value = false
    }
}
</script>
