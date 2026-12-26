<script setup lang="ts">
import { useData } from 'vitepress'
import { computed, ref, watch } from 'vue'
import { useText } from '../../i18n'
import { pageLink } from '../../i18n/locales'
import GuideNav from './GuideNav.vue'
import { GUIDE_PAGES, guideNeighbors } from './nav'

const { page } = useData()
const { t, englishPath, href } = useText()

const current = computed(() => pageLink(englishPath.value))
const neighbors = computed(() => guideNeighbors(current.value))
const currentText = computed(() => {
    const listed = GUIDE_PAGES.find((p) => p.link === current.value)
    return listed ? t.value.guide.page[listed.slug].text : page.value.title
})

// The page's h2s, extracted at build time (`markdown.headers` in config.ts), so the list is in
// the static page and needs no script.
const sections = computed(() => page.value.headers?.filter((h) => h.level === 2) ?? [])

// VitePress swaps pages in place, so an open menu would stay open over the page it led to.
const menu = ref<HTMLDetailsElement>()
const sectionMenu = ref<HTMLDetailsElement>()
watch(
    () => page.value.relativePath,
    () => {
        if (menu.value) menu.value.open = false
        if (sectionMenu.value) sectionMenu.value.open = false
    },
)
</script>

<template>
    <div class="container guide">
        <!-- The page tree and the section list are each in the page twice, and CSS shows one:
             a closed <details> can't be forced open by a media query, and neither list should
             need a click where there is room to show it. -->
        <details ref="menu" class="guide-menu guide-tree-menu">
            <summary>
                <span class="guide-menu-label">{{ t.guide.docs }}</span>
                <span class="guide-menu-page">{{ currentText }}</span>
            </summary>
            <nav :aria-label="t.guide.docs">
                <GuideNav :current="current" />
            </nav>
        </details>
        <nav class="guide-sidebar" :aria-label="t.guide.docs">
            <GuideNav :current="current" />
        </nav>

        <main id="main" class="guide-main">
            <details v-if="sections.length > 1" ref="sectionMenu" class="guide-menu guide-toc-menu">
                <summary>
                    <span class="guide-menu-label">{{ t.guide.onThisPage }}</span>
                </summary>
                <nav :aria-label="t.guide.onThisPage">
                    <ul role="list" class="guide-toc-list">
                        <li v-for="section in sections" :key="section.link">
                            <a :href="section.link">{{ section.title }}</a>
                        </li>
                    </ul>
                </nav>
            </details>
            <Content class="prose" />
            <nav
                v-if="neighbors.prev || neighbors.next"
                class="guide-pager"
                :aria-label="t.guide.pages"
            >
                <a v-if="neighbors.prev" :href="href(neighbors.prev.link)" class="guide-pager-prev">
                    <span class="guide-pager-label">{{ t.guide.previous }}</span>
                    {{ t.guide.page[neighbors.prev.slug].text }}
                </a>
                <a v-if="neighbors.next" :href="href(neighbors.next.link)" class="guide-pager-next">
                    <span class="guide-pager-label">{{ t.guide.next }}</span>
                    {{ t.guide.page[neighbors.next.slug].text }}
                </a>
            </nav>
        </main>

        <nav v-if="sections.length > 1" class="guide-toc" aria-labelledby="guide-toc-title">
            <p id="guide-toc-title" class="guide-toc-title">{{ t.guide.onThisPage }}</p>
            <ul role="list" class="guide-toc-list">
                <li v-for="section in sections" :key="section.link">
                    <a :href="section.link">{{ section.title }}</a>
                </li>
            </ul>
        </nav>
    </div>
</template>

<style scoped>
.guide {
    flex: 1;
    padding-block: 1.5rem 4rem;
}

.guide-main {
    min-width: 0;
}

/* A row that opens into a list: the page tree on a phone, the section list until there is a
   column for it. */
.guide-menu {
    margin-bottom: 1.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
}

/* The tree's menu sits right above it. */
.guide-tree-menu {
    margin-bottom: 0.75rem;
}

.guide-menu summary {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    padding: 0.6rem 0.9rem;
    cursor: pointer;
    /* The marker goes with `display: flex`; the chevron below stands in for it. */
    list-style: none;
}

.guide-menu summary::-webkit-details-marker {
    display: none;
}

.guide-menu summary::after {
    content: '';
    align-self: center;
    width: 0.5rem;
    height: 0.5rem;
    margin-inline-start: auto;
    border: solid var(--ink-soft);
    border-width: 0 2px 2px 0;
    rotate: 45deg;
    translate: 0 -25%;
}

.guide-menu[open] summary::after {
    rotate: -135deg;
    translate: 0 25%;
}

.guide-menu-label {
    font-weight: 700;
}

.guide-menu-page {
    color: var(--ink-soft);
}

.guide-menu nav {
    padding: 0.5rem 0.9rem 0.9rem;
    border-top: 1px solid var(--line);
}

.guide-sidebar,
.guide-toc {
    display: none;
}

.guide-pager {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
    max-width: 42rem;
    margin-top: 3rem;
    padding-top: 1.5rem;
    border-top: 1px solid var(--line);
}

.guide-pager a {
    display: block;
    flex: 1 1 12rem;
    padding: 0.75rem 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    font-weight: 700;
    text-decoration: none;
}

.guide-pager a:hover {
    border-color: var(--link);
}

/* Alone on the row when there is no previous page, it still sits on the right. */
.guide-pager-next {
    margin-inline-start: auto;
    text-align: end;
}

.guide-pager-label {
    display: block;
    color: var(--ink-faint);
    font-size: 0.8125rem;
    font-weight: 500;
}

.guide-toc-title {
    margin: 0 0 0.5rem;
    color: var(--ink-faint);
    font-size: 0.8125rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
}

.guide-toc-list {
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 0.875rem;
    line-height: 1.4;
}

.guide-toc-list a {
    display: block;
    padding-block: 0.25rem;
    color: var(--ink-soft);
    text-decoration: none;
}

.guide-toc-list a:hover {
    color: var(--ink);
    text-decoration: underline;
}

/* The lists scroll, which would clip an outline drawn outside the link. */
.guide-toc-list a:focus-visible {
    outline-offset: -2px;
}

/* A finger needs 44px: 14px text at 1.4 is 19.6px, so 12.2px above and below. */
@media (pointer: coarse) {
    .guide-toc-list a {
        padding-block: 0.7625rem;
    }
}

/* Wide enough for the tree beside the text: the sidebar takes over from the menu. */
@media (min-width: 60rem) {
    .guide {
        display: grid;
        grid-template-columns: 12rem minmax(0, 1fr);
        gap: 3rem;
        align-items: start;
        padding-top: 2.5rem;
    }

    /* The width left once the section list has its column at 76rem, held from here up so the
       text doesn't get narrower as the window gets wider. */
    .guide-main {
        max-width: 40rem;
    }

    .guide-tree-menu {
        display: none;
    }

    .guide-sidebar,
    .guide-toc {
        position: sticky;
        /* Below the sticky header, the same offset anchored headings stop at. */
        top: 5rem;
        max-height: calc(100dvh - 6rem);
        overflow-y: auto;
    }

    .guide-sidebar {
        display: block;
    }
}

/* And for the page's own sections on the other side: 12 + 40 + 10 and two 2rem gaps fill the
   container's 66rem. */
@media (min-width: 76rem) {
    .guide {
        grid-template-columns: 12rem minmax(0, 1fr) 10rem;
        gap: 2rem;
    }

    .guide-toc-menu {
        display: none;
    }

    .guide-toc {
        display: block;
    }
}
</style>
