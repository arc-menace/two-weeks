<template>
    <!-- Shown in place of a page whose code failed to load, so its skeleton doesn't pulse forever. -->
    <div
        class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center"
        role="alert"
    >
        <p class="text-danger m-0 text-sm">{{ $t('layout.pageLoadError.message') }}</p>
        <AppButton variant="tonal" size="small" @click="emit('retry')">{{
            $t('layout.pageLoadError.tryAgain')
        }}</AppButton>
    </div>
</template>

<script setup lang="ts">
import AppButton from '../ui/AppButton.vue'

const emit = defineEmits<{ retry: [] }>()
</script>
