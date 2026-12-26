<script setup lang="ts">
import { computed } from 'vue'
import { useText } from '../i18n'
import { isEnglishOnly, LOCALES } from '../i18n/locales'

// A link to a page that may exist only in English (the legal ones), which says so to a reader of
// another language. `to` is the English address. The markdown pages get the same from markdown.ts.
const { to } = defineProps<{ to: string }>()
const { t, locale, href } = useText()
const leavesLanguage = computed(() => locale.value !== 'en' && isEnglishOnly(to))
</script>

<template>
    <a :href="href(to)" :hreflang="leavesLanguage ? LOCALES.en.hreflang : undefined"
        ><slot />{{ leavesLanguage ? ` ${t.site.inEnglish}` : '' }}</a
    >
</template>
