<script setup lang="ts">
import { GUIDE_GROUPS } from './nav'
</script>

<!-- The guide's front page: the sidebar's tree with a line on each page, so it can't drift from it. -->
<template>
    <template v-for="group in GUIDE_GROUPS" :key="group.text">
        <h2>{{ group.text }}</h2>
        <ul>
            <li v-for="page in group.pages" :key="page.link">
                <a :href="page.link">{{ page.text }}</a>: {{ page.summary }}
            </li>
        </ul>
    </template>
</template>
