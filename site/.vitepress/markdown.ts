import type { MarkdownRenderer } from 'vitepress'
import { CATALOGS } from './catalogs'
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
