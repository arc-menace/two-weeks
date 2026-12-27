<script setup lang="ts">
import { useData } from 'vitepress'
import { computed } from 'vue'
import { useText } from '../i18n'
import GuideLayout from './guide/GuideLayout.vue'
import { isGuidePage } from './guide/nav'
import SiteFooter from './SiteFooter.vue'
import SiteHeader from './SiteHeader.vue'

// `layout: home` lays out its own sections edge to edge, the guide's pages sit beside its
// sidebar, `layout: wide` has the container's full width, and every other page is prose.
const { frontmatter, page } = useData()
const { t, englishPath } = useText()
const inGuide = computed(() => !page.value.isNotFound && isGuidePage(englishPath.value))
</script>

<template>
    <a class="skip-link" href="#main">{{ t.layout.skipToContent }}</a>
    <SiteHeader />
    <main v-if="frontmatter.layout === 'home'" id="main" class="main-home">
        <Content class="home" />
    </main>
    <main v-else-if="frontmatter.layout === 'wide'" id="main" class="container main">
        <Content />
    </main>
    <GuideLayout v-else-if="inGuide" />
    <main v-else id="main" class="container main">
        <Content class="prose" />
    </main>
    <SiteFooter />
</template>
