<script setup lang="ts">
import { useData } from 'vitepress'
import { computed } from 'vue'
import GuideLayout from './guide/GuideLayout.vue'
import { isGuidePage } from './guide/nav'
import SiteFooter from './SiteFooter.vue'
import SiteHeader from './SiteHeader.vue'

// `layout: home` lays out its own sections edge to edge, the guide's pages sit beside its
// sidebar, and every other page is prose.
const { frontmatter, page } = useData()
const inGuide = computed(() => isGuidePage(page.value.relativePath))
</script>

<template>
    <a class="skip-link" href="#main">Skip to content</a>
    <SiteHeader />
    <main v-if="frontmatter.layout === 'home'" id="main" class="main-home">
        <Content class="home" />
    </main>
    <GuideLayout v-else-if="inGuide" />
    <main v-else id="main" class="container main">
        <Content class="prose" />
    </main>
    <SiteFooter />
</template>
