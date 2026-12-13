<script setup lang="ts">
import { useData } from 'vitepress'
import SiteLogo from './SiteLogo.vue'

const { theme } = useData()

// The build's year, so the notice stays current without an edit each January.
const YEAR = new Date().getFullYear()
</script>

<template>
    <footer class="site-footer">
        <div class="container footer-bar">
            <nav class="footer-nav" aria-label="Footer">
                <a href="/guide/">Docs</a>
                <a href="/privacy">Privacy</a>
                <a href="/license">License</a>
                <a :href="theme.github">GitHub</a>
                <a :href="`mailto:${theme.email}`">{{ theme.email }}</a>
            </nav>
            <!-- The holder is package.json's author: two weeks isn't a legal entity, so can't hold it. -->
            <p class="copyright"><SiteLogo />two weeks © {{ YEAR }} Joe Hahn</p>
        </div>
    </footer>
</template>
