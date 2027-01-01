<template>
    <div
        class="tw-bar"
        :class="{ 'tw-bar--indeterminate': indeterminate, 'tw-bar--ai': color === 'ai' }"
        role="progressbar"
        aria-valuemin="0"
        :aria-valuemax="indeterminate ? undefined : max"
        :aria-valuenow="indeterminate ? undefined : value"
    >
        <div class="tw-bar__fill" :style="indeterminate ? undefined : { width: `${percent}%` }" />
    </div>
</template>

<script setup lang="ts">
// A thin bar for work that counts up; `indeterminate` until the total is known.
import { computed } from 'vue'

const props = withDefaults(
    defineProps<{
        value?: number
        max?: number
        indeterminate?: boolean
        /** `ai` for work an AI tool is doing. */
        color?: 'ai'
    }>(),
    { value: 0, max: 100, color: undefined },
)

const percent = computed(() => Math.min(100, Math.max(0, (props.value / props.max) * 100)))
</script>

<style scoped>
.tw-bar {
    --tw-bar-color: var(--color-brand-500);
    position: relative;
    height: 4px;
    overflow: hidden;
    background: color-mix(in srgb, var(--tw-bar-color) 24%, transparent);
}

.tw-bar--ai {
    --tw-bar-color: var(--color-ai-text);
}

.tw-bar__fill {
    height: 100%;
    background: var(--tw-bar-color);
    transition: width 200ms linear;
}

.tw-bar--indeterminate .tw-bar__fill {
    position: absolute;
    left: 0;
    width: 40%;
    animation: tw-bar-slide 1.4s ease-in-out infinite;
}

/* A transform, not `left`, which is laid out on every frame of an import that runs for minutes. */
@keyframes tw-bar-slide {
    from {
        transform: translateX(-100%);
    }
    /* The fill is 40% of the track, so 250% of itself is the track's far end. */
    to {
        transform: translateX(250%);
    }
}

/* A slide across the track is the motion to avoid; a slow pulse still says working. */
@media (prefers-reduced-motion: reduce) {
    .tw-bar--indeterminate .tw-bar__fill {
        left: 0;
        width: 100%;
        animation: tw-bar-pulse 2s ease-in-out infinite;
    }
}

@keyframes tw-bar-pulse {
    50% {
        opacity: 0.4;
    }
}
</style>
