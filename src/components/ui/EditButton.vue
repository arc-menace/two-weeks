<template>
    <AppButton
        variant="text"
        size="small"
        icon
        density="comfortable"
        :aria-label="label"
        :title="label"
    >
        <IconPencil class="h-3.5 w-3.5" aria-hidden="true" />
    </AppButton>
</template>

<script setup lang="ts">
// The pencil beside a row's red trash; the label names it for screen readers and the tooltip.
import AppButton from './AppButton.vue'
import IconPencil from '../../assets/icons/pencil.svg?component'

defineProps<{ label: string }>()
</script>
