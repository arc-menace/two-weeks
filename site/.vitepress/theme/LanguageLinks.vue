<script setup lang="ts">
import { useData } from 'vitepress'
import { computed } from 'vue'
import { useText } from '../i18n'
import { languageLinks } from '../i18n/locales'
import FaIcon from './home/FaIcon.vue'

// Drawn twice by SiteHeader (its own menu, and the phone's), each time in a named list. Plain
// links, so switching works without script and a language is never picked for the visitor.
const { page } = useData()
const { locale } = useText()
const links = computed(() => languageLinks(page.value))
</script>

<template>
    <!-- `role`: Safari drops a list's semantics once its markers are styled away. -->
    <ul role="list" class="language-links">
        <li v-for="link in links" :key="link.locale">
            <!-- Each name is in its own language, for eyes and for a screen reader's voice. -->
            <a
                :href="link.link"
                :hreflang="link.lang"
                :lang="link.lang"
                :aria-current="link.locale === locale ? 'true' : undefined"
                ><FaIcon v-if="link.locale === locale" name="check" />{{ link.name }}</a
            >
        </li>
    </ul>
</template>
