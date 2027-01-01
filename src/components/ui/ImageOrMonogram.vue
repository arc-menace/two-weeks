<template>
    <!-- A span, as it sits inside company buttons, which take phrasing content only. -->
    <span
        class="flex shrink-0 items-center justify-center overflow-hidden"
        :class="[
            round ? 'rounded-full' : 'rounded-lg',
            // Square images are logos; round ones are photos, which fill their circle.
            { 'logo-tile': !round && src && !broken },
        ]"
        :style="{ width: `${size}px`, height: `${size}px` }"
    >
        <img
            v-if="src && !broken"
            :src="src"
            :alt="alt"
            :width="size"
            :height="size"
            loading="lazy"
            decoding="async"
            class="h-full w-full"
            :class="round ? 'object-cover' : 'object-contain'"
            @error="onImageError"
        />
        <!-- Named like the image it stands in for, so it reads as the logo, not as letters. -->
        <span
            v-else
            :role="alt ? 'img' : undefined"
            :aria-label="alt || undefined"
            :aria-hidden="alt ? undefined : 'true'"
            class="flex h-full w-full items-center justify-center font-semibold text-white select-none"
            :style="{ backgroundColor: monogramColor, fontSize: `${size * 0.38}px` }"
        >
            {{ initials }}
        </span>
    </span>
</template>

<script setup lang="ts">
// An image from the asset store at any size, falling back to a colored
// monogram both when there is none and when the cached file fails to load.
// CompanyLogo and ContactAvatar are thin wrappers over this.
import { computed, ref, watch } from 'vue'

import { monogramHue, monogramInitials } from '../../shared/imageAsset'

const props = withDefaults(
    defineProps<{
        src: string | null
        name: string
        /** Empty when the name is already beside it, which makes it decorative. */
        alt: string
        size?: number
        round?: boolean
    }>(),
    { size: 40, round: false },
)

// A cached file can go missing under a row that still names it — a half-finished
// sweep, a userData directory restored from a backup. Treat a load error as "no
// image". Logged, though: a silent fallback once hid a renderer CSP that was
// blocking two-weeks-asset: outright, which looked exactly like "no logo found".
const broken = ref(false)

function onImageError() {
    console.error('[image] failed to load:', props.src)
    broken.value = true
}
watch(
    () => props.src,
    () => {
        broken.value = false
    },
)

const initials = computed(() => monogramInitials(props.name))
// Derived from the name, so it keeps the same color everywhere and across
// sessions. Fixed lightness rather than a theme token: white-on-45% is legible
// against both the light and the dark card.
const monogramColor = computed(() => `hsl(${monogramHue(props.name)} 45% 45%)`)
</script>
