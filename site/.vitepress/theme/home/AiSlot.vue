<script setup lang="ts">
import { useText } from '../../i18n'
import { RichText } from '../../i18n/RichText'
import { useAiMode } from './aiMode'
import FaIcon from './FaIcon.vue'

// Where a feature gains something with AI on. Shown only with the switch on, as the app hides its
// AI features while they are off.
defineProps<{ text: string }>()
const { t } = useText()
const { aiOn } = useAiMode()
</script>

<template>
    <div v-show="aiOn" class="ai-slot">
        <span class="badge"><FaIcon name="robot" /> {{ t.home.withAi }}</span>
        <p class="text">
            <RichText :text="text"
                ><template #strong="{ text: name }"
                    ><strong>{{ name }}</strong></template
                ></RichText
            >
        </p>
        <div v-if="$slots.default" class="body">
            <slot />
        </div>
    </div>
</template>

<style scoped>
.ai-slot {
    margin-top: 1.5rem;
    padding: 0.7rem 0.9rem 0.8rem;
    border: 1.5px solid var(--ai-line);
    border-radius: var(--radius);
    background: var(--ai-soft);
}

.badge {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    color: var(--ai);
    font-size: 0.8125rem;
    font-weight: 800;
    letter-spacing: 0.04em;
}

.text {
    margin: 0.4rem 0 0;
    color: var(--ink-soft);
    font-size: 0.9688rem;
    line-height: 1.5;
}

.text strong {
    color: var(--ink);
}

.body {
    padding-top: 0.7rem;
}
</style>
