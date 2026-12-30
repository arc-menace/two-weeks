<template>
    <div role="status" class="bg-brand-50 flex items-center gap-3 rounded px-3 py-1.5 text-sm">
        <span class="flex-1">{{ $t('ui.changedOutsideBar.message') }}</span>
        <AppButton color="primary" variant="tonal" size="small" @click="emit('reload')">
            {{ $t('common.reload') }}
        </AppButton>
    </div>
</template>

<script setup lang="ts">
import AppButton from './AppButton.vue'

const emit = defineEmits<{ reload: [] }>()
</script>
