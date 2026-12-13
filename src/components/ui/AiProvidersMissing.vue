<template>
    <div>
        <p class="text-ink-soft m-0 text-sm leading-relaxed">
            {{ $t('ui.aiProvidersMissing.message') }}
        </p>
        <ul class="m-0 mt-2 flex list-none flex-col gap-1 p-0">
            <li v-for="provider in providers" :key="provider.id" class="text-sm">
                <a
                    :href="provider.installUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-brand-600 no-underline hover:underline"
                >
                    {{ provider.label }}
                </a>
            </li>
        </ul>
        <AppButton
            class="mt-3"
            size="small"
            variant="tonal"
            :loading="checking"
            @click="emit('refresh')"
        >
            {{ $t('ui.aiProvidersMissing.checkAgain') }}
        </AppButton>
    </div>
</template>

<script setup lang="ts">
// Shown by onboarding and Settings when no AI CLI is installed.
import type { AiProviderInfo } from '../../shared/ai'
import AppButton from './AppButton.vue'

defineProps<{ providers: AiProviderInfo[]; checking?: boolean }>()
const emit = defineEmits<{ refresh: [] }>()
</script>
