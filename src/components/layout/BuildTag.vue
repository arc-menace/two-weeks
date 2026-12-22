<template>
    <span
        v-if="channel !== 'stable'"
        class="flex-none rounded-md px-1.5 py-0.5 text-[11px] leading-none font-semibold"
        :class="channel === 'beta' ? 'bg-beta text-beta-on' : 'bg-dev text-dev-on'"
    >
        {{ $t(channel === 'beta' ? 'layout.buildTag.beta' : 'layout.buildTag.dev') }}
    </span>
</template>

<script setup lang="ts">
// "beta" or "dev" beside the logo, in the colors of that build's app icon. Nothing in a stable build.
import { ref } from 'vue'
import { buildChannelFor, type BuildChannel } from '../../shared/buildChannel'

const channel = ref<BuildChannel>('stable')
// Vite's DEV is the renderer's "not packaged": only an unpackaged app loads the dev server.
void window.api
    .getAppVersion()
    .then((version) => (channel.value = buildChannelFor(version, !import.meta.env.DEV)))
</script>
