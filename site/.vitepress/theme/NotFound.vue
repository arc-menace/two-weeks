<script setup lang="ts">
import { onMounted } from 'vue'
import { useText } from '../i18n'
import { RichText } from '../i18n/RichText'
import { track } from './analytics'

const { t, href } = useText()

// Its own event, so broken links (ours or another site's) are one filter away in Umami.
onMounted(() => track('not-found', { path: location.pathname }))
</script>

<template>
    <h1>{{ t.notFound.title }}</h1>
    <p>
        <RichText :text="t.notFound.body"
            ><template #a="{ text }"
                ><a :href="href('/')">{{ text }}</a></template
            ></RichText
        >
    </p>
</template>
