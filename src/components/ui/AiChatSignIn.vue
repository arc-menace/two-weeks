<template>
    <p v-if="signedInAs" class="text-ink-soft m-0 text-sm" role="status">
        {{ $t('ui.aiChatSignIn.signedInTo', { provider: signedInAs }) }}
    </p>
    <AiSignIn
        v-else-if="provider?.canSignIn"
        :key="provider.id"
        :provider="provider"
        @signed-in="signedIn(provider.label)"
    />
</template>

<script setup lang="ts">
// Under a chat's error that signing in again would fix, so the user needn't leave for Settings (sc-391).
import { computed, ref } from 'vue'
import AiSignIn from './AiSignIn.vue'
import { useDeviceSettingsStore } from '../../store/deviceSettings'

const deviceStore = useDeviceSettingsStore()
const provider = computed(() => deviceStore.aiProvider)
const emit = defineEmits<{ signedIn: [] }>()
const signedInAs = ref<string | null>(null)

function signedIn(label: string) {
    signedInAs.value = label
    emit('signedIn')
}
</script>
