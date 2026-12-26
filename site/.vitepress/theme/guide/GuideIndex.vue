<script setup lang="ts">
import { useText } from '../../i18n'
import { GUIDE_GROUPS } from './nav'

const { t, href } = useText()
</script>

<!-- The guide's front page: the sidebar's tree with a line on each page, so it can't drift from it. -->
<template>
    <template v-for="group in GUIDE_GROUPS" :key="group.id">
        <h2>{{ t.guide.groups[group.id] }}</h2>
        <ul>
            <li v-for="page in group.pages" :key="page.link">
                <a :href="href(page.link)">{{ t.guide.page[page.slug].text }}</a>:
                {{ t.guide.page[page.slug].summary }}
            </li>
        </ul>
    </template>
</template>
