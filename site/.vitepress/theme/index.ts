import { inBrowser, type Theme } from 'vitepress'
import { loadTextBeforePages, redrawMissingPage } from '../i18n'
import { trackOutboundLinks } from './analytics'
import { manageFocus } from './focus'
import Layout from './Layout.vue'
import NotFound from './NotFound.vue'
// Bundled, so the page asks no font host for it.
import '@fontsource-variable/figtree'
import './style.css'

// Standalone theme: nothing from vitepress/theme, so none of its docs chrome or scripts.
export default {
    Layout,
    NotFound,
    enhanceApp({ router }) {
        loadTextBeforePages(router)
        if (!inBrowser) return
        redrawMissingPage(router)
        manageFocus(router)
        trackOutboundLinks()
    },
} satisfies Theme
