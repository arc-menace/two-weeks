<template>
    <svg
        class="tw-ring"
        :role="named() ? 'progressbar' : undefined"
        :aria-hidden="named() ? undefined : 'true'"
        viewBox="0 0 24 24"
        :width="size"
        :height="size"
        fill="none"
    >
        <circle
            cx="12"
            cy="12"
            :r="radius"
            stroke="currentColor"
            :stroke-width="stroke"
            stroke-linecap="round"
            :stroke-dasharray="`${circumference * 0.7} ${circumference}`"
        />
    </svg>
</template>

<script setup lang="ts">
// A spinner for work with no known length. Draws in the text color; name it with `aria-label`,
// or leave it unnamed beside text that already says what is happening.
// Drawn here, not a vendored icon: its stroke has to hold a px width at every size.
import { computed, useAttrs } from 'vue'

const props = withDefaults(
    defineProps<{
        /** Diameter in px. */
        size?: number
        /** Stroke in px at that size. */
        width?: number
    }>(),
    { size: 16, width: 2 },
)

// Unnamed, it is decoration: an unnamed progressbar is a violation, not a hint.
// A function, not a computed: attrs aren't reactive, but the render reruns when they change.
const attrs = useAttrs()
const named = () => !!attrs['aria-label'] || !!attrs['aria-labelledby']

// The viewBox is always 24, so the stroke scales to keep its px width at any size.
const stroke = computed(() => (props.width * 24) / props.size)
const radius = computed(() => 12 - stroke.value / 2)
const circumference = computed(() => 2 * Math.PI * radius.value)
</script>

<style scoped>
.tw-ring {
    flex: none;
    animation: tw-ring-spin 0.9s linear infinite;
}

@keyframes tw-ring-spin {
    to {
        transform: rotate(360deg);
    }
}

/* Still turns, slowly: stopped, it would read as stuck rather than working. */
@media (prefers-reduced-motion: reduce) {
    .tw-ring {
        animation-duration: 3s;
    }
}
</style>
