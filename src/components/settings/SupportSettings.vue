<template>
    <section class="flex flex-col gap-3">
        <p class="text-ink-soft m-0 text-sm">
            {{ $t('settings.supportSettings.intro') }}
        </p>
        <SupportLinks />
    </section>
</template>

<script setup lang="ts">
import SupportLinks from '../support/SupportLinks.vue'
</script>
