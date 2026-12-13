<script setup lang="ts">
import dark from '../../../src/assets/logo/logo-dark.svg?raw'
import light from '../../../src/assets/logo/logo-light.svg?raw'

// The source viewBox pads the mark into a square for the app icon; crop to the artwork.
// Ids are dropped so the two inlined copies don't collide.
function inline(svg: string): string {
    return svg.replace(/viewBox="[^"]*"/, 'viewBox="7 26 85 48"').replace(/\sid="[^"]*"/g, '')
}
</script>

<template>
    <span class="logo only-light" aria-hidden="true" v-html="inline(light)" />
    <span class="logo only-dark" aria-hidden="true" v-html="inline(dark)" />
</template>
