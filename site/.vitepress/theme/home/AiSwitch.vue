<script setup lang="ts">
import { useText } from '../../i18n'
import { track } from '../analytics'
import { useAiMode } from './aiMode'
import FaIcon from './FaIcon.vue'

// Named "AI features", the app's own setting it mirrors; `large` is the AI section's size.
const { large = false } = defineProps<{ large?: boolean }>()
const { aiOn, setAi } = useAiMode()
const { t } = useText()

function changed(event: Event) {
    const on = (event.target as HTMLInputElement).checked
    setAi(on)
    // Whether visitors care to see the app with AI off.
    track('ai-switch', { on })
}
</script>

<template>
    <!-- A real checkbox, so the keyboard and screen readers work without script of our own.
         `switch` is HTML's attribute for it (Safari only so far); `role` says so elsewhere. -->
    <label class="ai-switch" :class="{ large }">
        <input type="checkbox" switch role="switch" :checked="aiOn" @change="changed" />
        <span class="track" aria-hidden="true">
            <span class="knob"><FaIcon name="robot" /></span>
        </span>
        <span class="label">
            <span class="name">{{ t.home.aiSwitch.name }}</span>
            <!-- The checkbox already reports its state. -->
            <span class="state" aria-hidden="true">{{
                aiOn ? t.home.aiSwitch.on : t.home.aiSwitch.off
            }}</span>
        </span>
    </label>
</template>

<style scoped>
.ai-switch {
    --w: 3.25rem;
    --h: 1.875rem;
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 0.6rem;
    cursor: pointer;
    text-align: start;
    -webkit-tap-highlight-color: transparent;
}

.ai-switch.large {
    --w: 7rem;
    --h: 3.75rem;
    gap: 1.1rem;
}

/* Hidden from sight only: it still takes focus and is what assistive tech reads. */
input {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
}

.track {
    position: relative;
    flex: none;
    width: var(--w);
    height: var(--h);
    border-radius: 999px;
    background: var(--switch-off);
    box-shadow: inset 0 1px 3px rgb(0 0 0 / 0.14);
    transition: background 0.25s ease;
}

/* The knob is white in both themes, so its icon keeps the light theme's colors. */
.knob {
    position: absolute;
    top: 3px;
    left: 3px;
    display: grid;
    place-items: center;
    width: calc(var(--h) - 6px);
    height: calc(var(--h) - 6px);
    border-radius: 50%;
    background: #fff;
    color: #66716e;
    font-size: calc(var(--h) * 0.38);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.25);
    transition: color 0.25s ease;
}

/* The slide is the only movement; the colors still fade for someone who asked for less motion. */
@media (prefers-reduced-motion: no-preference) {
    .knob {
        transition:
            translate 0.2s ease,
            color 0.25s ease;
    }
}

.ai-switch:has(:checked) .track {
    background: var(--switch-on);
}

.ai-switch:has(:checked) .knob {
    translate: calc(var(--w) - var(--h)) 0;
    color: #026756;
}

/* The checkbox is out of sight, so its focus ring goes on what stands in for it. */
.ai-switch:has(:focus-visible) .track {
    outline: 2px solid var(--link);
    outline-offset: 2px;
}

.label {
    display: flex;
    align-items: baseline;
    gap: 0.4rem;
    font-weight: 700;
    line-height: 1.2;
}

.state {
    min-width: 1.6em;
    color: var(--ink-faint);
    font-weight: 600;
}

.ai-switch:has(:checked) .state {
    color: var(--ai);
}

.large .label {
    flex-direction: column;
    gap: 0.1rem;
    font-size: 1.25rem;
}

.large .state {
    font-size: 2rem;
    font-weight: 800;
    letter-spacing: -0.02em;
}

/* The small one is under a finger's height; the label's hit area grows, not its box. */
@media (pointer: coarse) {
    .ai-switch:not(.large)::after {
        position: absolute;
        inset: -0.45rem 0;
        content: '';
    }
}

/* Forced colors drop backgrounds and shadows, which is all the track and knob are. */
@media (forced-colors: active) {
    .track {
        border: 1px solid ButtonText;
        background: Canvas;
    }

    .knob {
        background: ButtonText;
        color: Canvas;
    }

    .ai-switch:has(:checked) .track {
        border-color: Highlight;
        background: Highlight;
    }

    .ai-switch:has(:checked) .knob {
        background: HighlightText;
        color: Highlight;
    }
}
</style>
