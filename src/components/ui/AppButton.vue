<template>
    <component
        :is="to ? RouterLink : href ? 'a' : 'button'"
        class="tw-btn"
        :class="[
            `tw-btn--${variant}`,
            `tw-btn--${size}`,
            color ? `tw-btn--${color}` : '',
            {
                'tw-btn--icon': icon,
                'tw-btn--comfortable': density === 'comfortable',
                'tw-btn--block': block,
                'tw-btn--loading': loading,
            },
        ]"
        v-bind="to ? { to } : href ? { href } : { type, disabled }"
        :aria-busy="loading || undefined"
        @click.capture="swallowWhileLoading"
    >
        <span class="tw-btn__content"><slot /></span>
        <ProgressRing v-if="loading" class="tw-btn__spinner" :size="16" />
    </component>
</template>

<script setup lang="ts">
// The app's button. Sizes and tints follow the Vuetify button it replaced (sc-349),
// so the swap changed no layout.
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import ProgressRing from './ProgressRing.vue'

const props = withDefaults(
    defineProps<{
        /** `elevated` is `flat` with a shadow. */
        variant?: 'elevated' | 'flat' | 'tonal' | 'text'
        /** Unset draws in the text color; `secondary` in the muted one; `ai` on anything that runs an AI tool. */
        color?: 'primary' | 'secondary' | 'error' | 'ai'
        size?: 'x-small' | 'small' | 'default'
        /** A round button around a lone icon; name it with `aria-label`. */
        icon?: boolean
        /** `comfortable` shrinks an icon button to the height of a text one. */
        density?: 'comfortable'
        /** Fills its container's width. */
        block?: boolean
        /** Swaps the label for a spinner and takes no clicks; the width stays. */
        loading?: boolean
        disabled?: boolean
        type?: 'button' | 'submit' | 'reset'
        /** Renders a router link. */
        to?: RouteLocationRaw
        /** Renders a plain link. */
        href?: string
    }>(),
    {
        variant: 'elevated',
        color: undefined,
        size: 'default',
        density: undefined,
        type: 'button',
        to: undefined,
        href: undefined,
    },
)

// Not `disabled`, which would drop keyboard focus; capture runs before the caller's listener.
function swallowWhileLoading(event: MouseEvent) {
    if (!props.loading) return
    event.preventDefault()
    event.stopImmediatePropagation()
}
</script>

<style scoped>
/* Layered under utilities, so a caller's class (ml-auto, px-0) wins without `!`. */
@layer components {
    .tw-btn {
        --tw-btn-color: var(--color-ink);
        --tw-btn-height: 36px;
        position: relative;
        display: inline-flex;
        flex: none;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        height: var(--tw-btn-height);
        min-width: 64px;
        padding: 0 16px;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: var(--tw-btn-color);
        font: inherit;
        text-decoration: none;
        white-space: nowrap;
        cursor: pointer;
        user-select: none;
        transition:
            background-color 150ms,
            box-shadow 150ms;
    }

    .tw-btn--small {
        --tw-btn-height: 28px;
        min-width: 50px;
        padding: 0 12px;
    }

    .tw-btn--x-small {
        --tw-btn-height: 20px;
        min-width: 36px;
        padding: 0 8px;
    }

    /* brand-500 for text and outlines, which needs the lighter teal in dark mode; the fill below uses primary. */
    .tw-btn--primary {
        --tw-btn-color: var(--color-brand-500);
    }

    .tw-btn--secondary {
        --tw-btn-color: var(--color-ink-soft);
    }

    .tw-btn--error {
        --tw-btn-color: var(--color-danger);
    }

    .tw-btn--ai {
        --tw-btn-color: var(--color-ai-text);
    }

    .tw-btn--block {
        display: flex;
        width: 100%;
    }

    .tw-btn--icon {
        width: calc(var(--tw-btn-height) + 12px);
        height: calc(var(--tw-btn-height) + 12px);
        min-width: 0;
        padding: 0;
        border-radius: 50%;
    }

    .tw-btn--icon.tw-btn--comfortable {
        width: var(--tw-btn-height);
        height: var(--tw-btn-height);
    }

    .tw-btn__content {
        display: inline-flex;
        align-items: center;
        justify-content: center;
    }

    /* A tint behind the label eats its contrast; pulling it toward ink keeps 4.5:1 up to a 16% tint. */
    .tw-btn--text,
    .tw-btn--tonal {
        color: color-mix(in srgb, var(--tw-btn-color) 70%, var(--color-ink));
    }

    .tw-btn--text:hover {
        background: color-mix(in srgb, var(--tw-btn-color) 8%, transparent);
    }

    .tw-btn--text:active,
    .tw-btn--text:focus-visible {
        background: color-mix(in srgb, var(--tw-btn-color) 12%, transparent);
    }

    /* Capped at 16%: past that the label drops under 4.5:1 in a dark modal. */
    .tw-btn--tonal {
        background: color-mix(in srgb, var(--tw-btn-color) 10%, transparent);
    }

    .tw-btn--tonal:hover {
        background: color-mix(in srgb, var(--tw-btn-color) 14%, transparent);
    }

    .tw-btn--tonal:active,
    .tw-btn--tonal:focus-visible {
        background: color-mix(in srgb, var(--tw-btn-color) 16%, transparent);
    }

    /* Filled: uncolored sits on the card color, colored carries white text. */
    .tw-btn--flat,
    .tw-btn--elevated {
        --tw-btn-fill: var(--color-card);
        --tw-btn-on-fill: var(--color-ink);
        /* Hover and press mix this in. Toward the label's color on a plain fill. */
        --tw-btn-shade: var(--tw-btn-on-fill);
        background: var(--tw-btn-fill);
        color: var(--tw-btn-on-fill);
    }

    .tw-btn--flat:is(.tw-btn--primary, .tw-btn--error),
    .tw-btn--elevated:is(.tw-btn--primary, .tw-btn--error) {
        --tw-btn-fill: var(--tw-btn-color);
        --tw-btn-on-fill: #ffffff;
        /* Darkened, since lightening toward white would drop the label under 4.5:1. */
        --tw-btn-shade: #000000;
    }

    .tw-btn--flat.tw-btn--primary,
    .tw-btn--elevated.tw-btn--primary {
        --tw-btn-fill: var(--color-primary);
    }

    .tw-btn--flat.tw-btn--error,
    .tw-btn--elevated.tw-btn--error {
        --tw-btn-fill: var(--color-danger-fill);
    }

    /* Cobalt keeps the same fill in both themes, and its own hover shade. */
    .tw-btn--flat.tw-btn--ai,
    .tw-btn--elevated.tw-btn--ai {
        --tw-btn-fill: var(--color-ai);
        --tw-btn-on-fill: var(--color-ai-on);
    }

    .tw-btn--flat.tw-btn--ai:hover,
    .tw-btn--elevated.tw-btn--ai:hover {
        background: var(--color-ai-hover);
    }

    .tw-btn--flat.tw-btn--ai:active,
    .tw-btn--elevated.tw-btn--ai:active {
        background: color-mix(in srgb, #000000 8%, var(--color-ai-hover));
    }

    .tw-btn--flat:hover,
    .tw-btn--elevated:hover {
        background: color-mix(in srgb, var(--tw-btn-shade) 8%, var(--tw-btn-fill));
    }

    .tw-btn--flat:active,
    .tw-btn--elevated:active {
        background: color-mix(in srgb, var(--tw-btn-shade) 12%, var(--tw-btn-fill));
    }

    .tw-btn--elevated {
        box-shadow:
            0 1px 2px rgb(0 0 0 / 0.3),
            0 1px 3px 1px rgb(0 0 0 / 0.15);
    }

    .tw-btn:disabled {
        pointer-events: none;
        cursor: default;
    }

    .tw-btn--text:disabled,
    .tw-btn--tonal:disabled {
        opacity: 0.5;
    }

    /* Looks disabled but keeps its focus and clicks, for a caller that ignores them itself. */
    .tw-btn[aria-disabled='true'] {
        cursor: default;
    }

    /* A tint of ink rather than a faded fill, which still reads as clickable. */
    .tw-btn--flat:is(:disabled, [aria-disabled='true']),
    .tw-btn--elevated:is(:disabled, [aria-disabled='true']) {
        background: color-mix(in srgb, var(--color-ink) 10%, transparent);
        color: var(--color-ink-faint);
        box-shadow: none;
    }

    .tw-btn--loading {
        pointer-events: none;
    }

    /* Hidden, not removed, so the button keeps its width while it spins. */
    .tw-btn--loading .tw-btn__content {
        visibility: hidden;
    }

    .tw-btn__spinner {
        position: absolute;
        inset: 0;
        margin: auto;
    }
}
</style>
