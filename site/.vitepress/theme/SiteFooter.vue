<script setup lang="ts">
import { useData } from 'vitepress'
import { useText } from '../i18n'
import SiteLink from './SiteLink.vue'
import SiteLogo from './SiteLogo.vue'

const { theme } = useData()
const { t, locale } = useText()

// The build's year, so the notice stays current without an edit each January.
const YEAR = new Date().getFullYear()
</script>

<template>
    <footer class="site-footer">
        <div class="container footer-bar">
            <p v-if="locale !== 'en'" class="translation-note">{{ t.site.aiTranslated }}</p>
            <nav class="footer-nav" :aria-label="t.layout.footerNav">
                <SiteLink to="/guide/">{{ t.layout.docs }}</SiteLink>
                <SiteLink to="/faq">{{ t.layout.faq }}</SiteLink>
                <SiteLink to="/privacy">{{ t.layout.privacy }}</SiteLink>
                <SiteLink to="/license">{{ t.layout.license }}</SiteLink>
                <SiteLink to="/support">{{ t.layout.support }}</SiteLink>
                <a :href="theme.github">GitHub</a>
                <a :href="`mailto:${theme.email}`">{{ theme.email }}</a>
            </nav>
            <!-- The holder is package.json's author: two weeks isn't a legal entity, so can't hold it. -->
            <p class="copyright"><SiteLogo />two weeks © {{ YEAR }} Joe Hahn</p>
        </div>
    </footer>
</template>
