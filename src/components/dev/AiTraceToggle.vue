<template>
    <button
        v-if="devFeaturesEnabled"
        type="button"
        :title="$t('dev.aiTraceToggle.label')"
        :aria-label="$t('dev.aiTraceToggle.label')"
        :aria-pressed="showFullAiMessages"
        class="hover:bg-paper flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-md border-0 bg-transparent transition-colors"
        :class="showFullAiMessages ? 'text-brand-600' : 'text-ink-soft hover:text-ink'"
        @click="showFullAiMessages = !showFullAiMessages"
    >
        <IconBug class="h-3 w-3" aria-hidden="true" />
    </button>
</template>

<script setup lang="ts">
// A chat header's switch for the "Full AI messages" view; one setting for every chat.
import IconBug from '../../assets/icons/bug.svg?component'
import { showFullAiMessages } from '../../composables/aiTrace'
import { devFeaturesEnabled } from '../../composables/devFeatures'
</script>
