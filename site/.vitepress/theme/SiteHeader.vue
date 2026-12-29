<script setup lang="ts">
import { useData } from 'vitepress'
import { computed, useTemplateRef, watch } from 'vue'
import { useText } from '../i18n'
import { isGuidePage } from './guide/nav'
import { heroDownloadInView } from './heroDownload'
import FaIcon from './home/FaIcon.vue'
import LanguageLinks from './LanguageLinks.vue'
import GuideSearch from './search/GuideSearch.vue'
import SiteLogo from './SiteLogo.vue'
import ThemeToggle from './ThemeToggle.vue'

const { page, theme } = useData()
const { t, englishPath, href } = useText()

// Hidden while the home page's own Download button is in view, so there aren't two at once.
const downloadAway = computed(() => englishPath.value === 'index.md' && heroDownloadInView.value)

const inGuide = computed(() => !page.value.isNotFound && isGuidePage(englishPath.value))

// Every guide page marks the one "Docs" link: as the page on the guide's index, and as the
// section it is in on the rest, which the sidebar marks as the page.
const docsCurrent = computed(() => {
    if (!inGuide.value) return undefined
    return englishPath.value === 'guide/index.md' ? 'page' : 'true'
})

function current(file: string): 'page' | undefined {
    return englishPath.value === file ? 'page' : undefined
}

// VitePress swaps pages in place, so an open menu would stay open over the page it led to.
// A link to the page already open changes no path, so a tap on any link closes it too.
const menu = useTemplateRef<HTMLElement>('menu')
const languages = useTemplateRef<HTMLElement>('languages')
function closeMenus() {
    for (const open of [menu.value, languages.value])
        if (open?.matches(':popover-open')) open.hidePopover()
}
watch(() => page.value.relativePath, closeMenus)
function onMenuClick(event: MouseEvent) {
    if ((event.target as Element).closest('a')) closeMenus()
}
</script>

<template>
    <header class="site-header">
        <div class="container header-bar">
            <a :href="href('/')" class="brand"
                ><SiteLogo /><span class="brand-name">two weeks</span></a
            >
            <GuideSearch v-if="inGuide" />
            <nav class="header-nav" :aria-label="t.layout.mainNav">
                <a
                    :href="href('/download')"
                    class="button header-download"
                    :class="{ away: downloadAway }"
                    :aria-current="current('download.md')"
                    data-umami-event="download-cta"
                    data-umami-event-from="header"
                    >{{ t.layout.download }}</a
                >
                <!-- `wide-only`s are hidden on a phone, where the menu holds them instead. -->
                <a :href="href('/guide/')" class="nav-link wide-only" :aria-current="docsCurrent">{{
                    t.layout.docs
                }}</a>
                <a
                    :href="href('/faq')"
                    class="nav-link wide-only"
                    :aria-current="current('faq.md')"
                    >{{ t.layout.faq }}</a
                >
                <a :href="theme.github" class="nav-link wide-only">GitHub</a>
                <ThemeToggle class="wide-only" />
                <button
                    type="button"
                    class="language-button wide-only"
                    popovertarget="language-menu"
                >
                    <FaIcon name="language" /><span class="visually-hidden">{{
                        t.layout.language
                    }}</span>
                </button>
                <div
                    id="language-menu"
                    ref="languages"
                    popover
                    class="site-menu language-menu"
                    @click="onMenuClick"
                >
                    <LanguageLinks :aria-label="t.layout.language" />
                </div>
                <!-- A popover opens, closes on Esc or a tap outside, and reports itself expanded
                     with no script, so the menu works before the page hydrates. -->
                <button type="button" class="menu-button" popovertarget="site-menu">
                    <FaIcon name="bars" /><span class="visually-hidden">{{ t.layout.menu }}</span>
                </button>
                <div
                    id="site-menu"
                    ref="menu"
                    popover
                    class="site-menu phone-menu"
                    @click="onMenuClick"
                >
                    <a :href="href('/guide/')" :aria-current="docsCurrent">{{ t.layout.docs }}</a>
                    <a :href="href('/faq')" :aria-current="current('faq.md')">{{ t.layout.faq }}</a>
                    <a :href="theme.github">GitHub</a>
                    <ThemeToggle labelled />
                    <p id="site-menu-language" class="site-menu-label">{{ t.layout.language }}</p>
                    <LanguageLinks aria-labelledby="site-menu-language" />
                </div>
            </nav>
        </div>
    </header>
</template>
