<template>
    <!-- As wide as both selects whenever some model has levels, so the text beside them never rewraps. -->
    <div class="mt-1 flex flex-none justify-end" :class="{ 'w-[17.5rem]': providerHasEffort }">
        <div class="w-40 flex-none"><slot name="model" /></div>
        <Transition name="tw-reveal-inline">
            <div v-if="supportsEffort" class="ms-2 w-28 flex-none">
                <div class="w-28"><slot name="effort" /></div>
            </div>
        </Transition>
    </div>
</template>

<script setup lang="ts">
// A Settings row's model select, and the thinking level that slides in beside it for a model that has one.
import { computed } from 'vue'

import { useDeviceSettingsStore } from '../../store/deviceSettings'

defineProps<{
    /** The picked model has thinking levels. */
    supportsEffort: boolean
}>()

const deviceStore = useDeviceSettingsStore()
const providerHasEffort = computed(() => !!deviceStore.aiProvider?.capabilities.effort)
</script>
