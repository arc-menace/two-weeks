<template>
    <AppButton
        variant="text"
        size="small"
        icon
        density="comfortable"
        class="tw-add-btn"
        :aria-label="label"
        :title="label"
    >
        <IconPlus class="h-3.5 w-3.5" aria-hidden="true" />
    </AppButton>
</template>

<script setup lang="ts">
// A bare + that names its action only in its label and tooltip; it fills with primary on hover.
import AppButton from './AppButton.vue'
import IconPlus from '../../assets/icons/plus.svg?component'

defineProps<{ label: string }>()
</script>

<style scoped>
@layer components {
    .tw-add-btn:is(:hover, :focus-visible, :active) {
        background: var(--color-primary);
        color: #ffffff;
    }
}
</style>
