<script setup lang="ts">
import { ICONS, type IconName } from './icons'

// Decorative only: the text beside an icon carries the meaning. Styled by `.fa` in style.css,
// since scoped styles don't reach v-html.
defineProps<{ name: IconName }>()
</script>

<template>
    <span class="fa" aria-hidden="true" v-html="ICONS[name]" />
</template>
