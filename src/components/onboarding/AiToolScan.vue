<template>
    <div class="flex flex-col items-center" :style="vars">
        <div class="tw-scan-rings" aria-hidden="true">
            <span v-for="i in 2" :key="i" class="tw-scan-ripple" />
        </div>
        <p class="text-ink-soft mt-2 text-sm" role="status">
            {{ $t('onboarding.aiFeaturesStep.looking') }}
        </p>
    </div>
</template>

<script setup lang="ts">
// Plays while onboarding checks which AI tools are installed.
import { computed } from 'vue'

import type { AiScanTiming } from './aiScanTiming'

const props = defineProps<{ timing: AiScanTiming }>()

const vars = computed(() => ({
    '--scan-ripple': `${props.timing.rippleMs}ms`,
    '--scan-ripple-size': `${props.timing.ripplePx}px`,
}))
</script>

<style scoped>
.tw-scan-rings {
    position: relative;
    width: var(--scan-ripple-size);
    height: var(--scan-ripple-size);
}

.tw-scan-ripple {
    position: absolute;
    inset: 0;
    border: 2px solid var(--color-brand-500);
    border-radius: 50%;
    opacity: 0;
    animation: tw-scan-ripple var(--scan-ripple) ease-out infinite;
}

/* Half a cycle ahead, so one is always on its way out. */
.tw-scan-ripple + .tw-scan-ripple {
    animation-delay: calc(var(--scan-ripple) / -2);
}

@keyframes tw-scan-ripple {
    from {
        opacity: 0.6;
        transform: scale(0.1);
    }
    to {
        opacity: 0;
        transform: scale(1);
    }
}

/* Nothing grows; one ring fades in and out, so it still says working. */
@media (prefers-reduced-motion: reduce) {
    .tw-scan-ripple {
        opacity: 0.6;
        transform: scale(0.5);
        animation: tw-scan-pulse 2s ease-in-out infinite;
    }

    .tw-scan-ripple + .tw-scan-ripple {
        display: none;
    }
}

@keyframes tw-scan-pulse {
    50% {
        opacity: 0.2;
    }
}
</style>
