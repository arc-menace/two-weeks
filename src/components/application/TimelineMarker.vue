<template>
    <span
        class="tw-marker"
        :class="{ 'tw-marker--upcoming': !complete }"
        :style="{
            '--tw-marker-color': color ? statusShade(color) : 'var(--color-ink-soft)',
            '--tw-marker-on': onColor,
        }"
    >
        <component :is="iconComp" v-if="iconComp" class="tw-marker__icon" aria-hidden="true" />
        <span v-else class="tw-marker__dot" aria-hidden="true"></span>
    </span>
</template>

<script setup lang="ts">
// A timeline step's circle, for the summary card, the details timeline and its
// panel: filled when done, outlined when not, so the two read apart without
// relying on hue. Size comes from --tw-marker-size.
import { computed } from 'vue'

import { iconComponent } from '../../composables/icons'
import { statusIcon, statusShade } from '../../composables/statusColor'

const props = defineProps<{
    icon: string | null
    color: string | null
    complete: boolean
}>()

const iconComp = computed(() => iconComponent(props.icon))
const onColor = computed(() => (props.color ? statusIcon(props.color) : 'var(--color-paper)'))
</script>

<style scoped>
.tw-marker {
    --tw-size: var(--tw-marker-size, 2rem);
    width: var(--tw-size);
    height: var(--tw-size);
    flex: none;
    display: inline-grid;
    place-items: center;
    border-radius: 9999px;
    border: 1.5px solid var(--tw-marker-color);
    background: var(--tw-marker-color);
    color: var(--tw-marker-on);
    transition:
        background-color 150ms,
        color 150ms;
}

/* Filled with whatever it sits on, so the rail line stops at its edge. */
.tw-marker--upcoming {
    background: var(--tw-marker-bg, var(--color-paper));
    color: var(--tw-marker-color);
}

.tw-marker__icon {
    width: calc(var(--tw-size) / 2);
    height: calc(var(--tw-size) / 2);
}

.tw-marker__dot {
    width: calc(var(--tw-size) / 4);
    height: calc(var(--tw-size) / 4);
    border-radius: 9999px;
    background: currentColor;
}
</style>
