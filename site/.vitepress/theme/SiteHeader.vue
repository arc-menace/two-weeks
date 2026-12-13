<script setup lang="ts">
import { useData } from 'vitepress'
import { computed, useTemplateRef, watch } from 'vue'
import { isGuidePage } from './guide/nav'
import { heroDownloadInView } from './heroDownload'
import FaIcon from './home/FaIcon.vue'
import SiteLogo from './SiteLogo.vue'
import ThemeToggle from './ThemeToggle.vue'

const { page, theme } = useData()

// Hidden while the home page's own Download button is in view, so there aren't two at once.
const downloadAway = computed(
    () => page.value.relativePath === 'index.md' && heroDownloadInView.value,
)

// Every guide page marks the one "Docs" link: as the page on the guide's index, and as the
// section it is in on the rest, which the sidebar marks as the page.
const docsCurrent = computed(() => {
    if (!isGuidePage(page.value.relativePath)) return undefined
    return page.value.relativePath === 'guide/index.md' ? 'page' : 'true'
})

function current(file: string): 'page' | undefined {
    return page.value.relativePath === file ? 'page' : undefined
}

// VitePress swaps pages in place, so an open menu would stay open over the page it led to.
// A link to the page already open changes no path, so a tap on any link closes it too.
const menu = useTemplateRef<HTMLElement>('menu')
function closeMenu() {
    if (menu.value?.matches(':popover-open')) menu.value.hidePopover()
}
watch(() => page.value.relativePath, closeMenu)
function onMenuClick(event: MouseEvent) {
    if ((event.target as Element).closest('a')) closeMenu()
}
</script>

<template>
    <header class="site-header">
        <div class="container header-bar">
            <a href="/" class="brand"><SiteLogo /><span class="brand-name">two weeks</span></a>
            <nav class="header-nav" aria-label="Main">
                <a
                    href="/download"
                    class="button header-download"
                    :class="{ away: downloadAway }"
                    :aria-current="current('download.md')"
                    data-umami-event="download-cta"
                    data-umami-event-from="header"
                    >Download</a
                >
                <!-- `wide-only`s are hidden on a phone, where the menu holds them instead. -->
                <a href="/guide/" class="nav-link wide-only" :aria-current="docsCurrent">Docs</a>
                <a :href="theme.github" class="nav-link wide-only">GitHub</a>
                <ThemeToggle class="wide-only" />
                <!-- A popover opens, closes on Esc or a tap outside, and reports itself expanded
                     with no script, so the menu works before the page hydrates. -->
                <button type="button" class="menu-button" popovertarget="site-menu">
                    <FaIcon name="bars" /><span class="visually-hidden">Menu</span>
                </button>
                <div id="site-menu" ref="menu" popover class="site-menu" @click="onMenuClick">
                    <a href="/guide/" :aria-current="docsCurrent">Docs</a>
                    <a :href="theme.github">GitHub</a>
                    <ThemeToggle labelled />
                </div>
            </nav>
        </div>
    </header>
</template>
