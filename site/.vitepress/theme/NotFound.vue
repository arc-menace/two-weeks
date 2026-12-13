<script setup lang="ts">
import { onMounted } from 'vue'
import { track } from './analytics'

// Its own event, so broken links (ours or another site's) are one filter away in Umami.
onMounted(() => track('not-found', { path: location.pathname }))
</script>

<template>
    <h1>Page not found</h1>
    <p>There is nothing at this address. <a href="/">Go to the home page</a>.</p>
</template>
