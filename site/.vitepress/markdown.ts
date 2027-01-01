import type { MarkdownOptions, MarkdownRenderer } from 'vitepress'
import { CATALOGS } from './catalogs'
import { guidePictures } from './guidePictures'
import { isEnglishOnly, LOCALES, localeOf } from './i18n/locales'

/** The site's own words for the page being rendered. */
export function textOf(env: { relativePath?: string }) {
    return CATALOGS[localeOf(env.relativePath ?? '')].site
}

/** On a translated page, a link to a page that exists only in English says so, as SiteLink.vue does
 *  in the theme. Here rather than in the text, so no translation can leave it out. */
export function markEnglishOnlyLinks(md: MarkdownRenderer) {
    md.core.ruler.push('english-only-links', (state) => {
        if (localeOf(state.env.relativePath ?? '') === 'en') return
        for (const token of state.tokens) {
            let english = false
            token.children = (token.children ?? []).flatMap((child) => {
                if (child.type === 'link_open') {
                    english = isEnglishOnly(child.attrGet('href') ?? '')
                    if (english) child.attrSet('hreflang', LOCALES.en.hreflang)
                }
                if (child.type !== 'link_close' || !english) return [child]
                const marker = new state.Token('text', '', 0)
                marker.content = ` ${textOf(state.env).inEnglish}`
                return [marker, child]
            })
        }
    })
}

/** How the pages are rendered, and the search index built from them (guideSearch.ts). */
export const markdownOptions: MarkdownOptions = {
    // Each page's h2s land in its page data, for the guide's "On this page" list.
    headers: { level: [2] },
    // VitePress's default github-light has tokens under 4.5:1 on the code block's background.
    theme: { light: 'github-light-high-contrast', dark: 'github-dark' },
    // A table scrolls sideways on a phone, so it sits in a focusable, named region. VitePress's
    // own `<table tabindex="0">` is focusable but neither named nor a region.
    config(md) {
        md.renderer.rules.table_open = (_tokens, _at, _options, env) =>
            `<div class="table-scroll" role="region" aria-label="${md.utils.escapeHtml(textOf(env).table)}" tabindex="0"><table>\n`
        md.renderer.rules.table_close = () => '</table></div>\n'
        markEnglishOnlyLinks(md)
        guidePictures(md)
    },
}
