<script setup lang="ts">
import { useId } from 'vue'
import { useText } from '../../i18n'
import { GUIDE_GROUPS, GUIDE_INDEX } from './nav'

// The page tree. Drawn twice by GuideLayout (the sidebar, and the phone's menu), so it holds no
// landmark of its own: each caller wraps it in a named <nav>.
// `current` is the page's English address, as nav.ts lists it.
defineProps<{ current: string }>()
const { t, href } = useText()

// Each group's label names its list. Unique per copy, since two are on the page.
const id = useId()
</script>

<template>
    <div class="guide-nav">
        <a
            class="guide-nav-link"
            :href="href(GUIDE_INDEX.link)"
            :aria-current="current === GUIDE_INDEX.link ? 'page' : undefined"
            >{{ t.guide.page[GUIDE_INDEX.slug].text }}</a
        >
        <template v-for="(group, at) in GUIDE_GROUPS" :key="group.id">
            <!-- Not a heading: the tree comes before the page's h1 and would sit above it in the outline. -->
            <p :id="`${id}-${at}`" class="guide-nav-group">
                {{ t.guide.groups[group.id] }}
            </p>
            <!-- role: Safari drops a list's semantics once its markers are styled away. -->
            <ul role="list" :aria-labelledby="`${id}-${at}`">
                <li v-for="page in group.pages" :key="page.link">
                    <a
                        class="guide-nav-link"
                        :href="href(page.link)"
                        :aria-current="current === page.link ? 'page' : undefined"
                        >{{ t.guide.page[page.slug].text }}</a
                    >
                </li>
            </ul>
        </template>
    </div>
</template>

<style scoped>
.guide-nav {
    font-size: 0.9375rem;
    line-height: 1.4;
}

.guide-nav-group {
    margin: 1.25rem 0 0.25rem;
    color: var(--ink-faint);
    font-size: 0.8125rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
}

ul {
    margin: 0;
    padding: 0;
    list-style: none;
}

.guide-nav-link {
    display: block;
    /* The bar on the current page sits in this border, so no link shifts when it shows. */
    padding: 0.3rem 0.75rem;
    border-inline-start: 2px solid var(--line);
    color: var(--ink-soft);
    text-decoration: none;
}

.guide-nav-link:hover {
    color: var(--ink);
}

/* Bold and barred as well as darker: color alone isn't a mark everyone can see. */
.guide-nav-link[aria-current='page'] {
    border-inline-start-color: var(--link);
    color: var(--ink);
    font-weight: 700;
}

/* The sidebar scrolls, which would clip an outline drawn outside the link. */
.guide-nav-link:focus-visible {
    outline-offset: -2px;
}

/* A finger needs 44px: 15px text at 1.4 is 21px, so 11.5px above and below. */
@media (pointer: coarse) {
    .guide-nav-link {
        padding-block: 0.71875rem;
    }
}
</style>
