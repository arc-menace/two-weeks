// The guide's search index, one per language, built from the same markdown as its pages.
// docs/build.md, "Site", says why it isn't VitePress's own.
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { createMarkdownRenderer } from 'vitepress'
import { LOCALE_CODES, localizedLink, type Locale } from './i18n/locales'
import { markdownOptions } from './markdown'
import { GUIDE_PAGES } from './theme/guide/nav'
import { createGuideIndex, type GuideIndex, type GuideSection } from './theme/search/guideIndex'

const SITE_DIR = fileURLToPath(new URL('..', import.meta.url))
const MODULE = 'virtual:guide-index/'

const HEADING = /<h([1-6]) id="([^"]*)"[^>]*>(.*?)<\/h\1>/gs

/** What a reader sees of some rendered markdown, on one line. */
function visibleText(html: string): string {
    return (
        html
            .replace(/<!--.*?-->/gs, '')
            // A code block's language and a heading's permalink are the theme's, not the page's.
            .replace(/<span class="lang">.*?<\/span>|<a class="header-anchor".*?<\/a>/gs, '')
            .replace(/<[^>]*>/g, '')
            // All that markdown-it escapes. `&amp;` last, or `&amp;lt;` would be unescaped twice.
            .replaceAll('&lt;', '<')
            .replaceAll('&gt;', '>')
            .replaceAll('&quot;', '"')
            .replaceAll('&amp;', '&')
            .replace(/\s+/g, ' ')
            .trim()
    )
}

/** A rendered page as one section per heading. The page's own title leads to the top of the page. */
export function splitSections(html: string, link: string): GuideSection[] {
    const headings = [...html.matchAll(HEADING)]
    const above: string[] = []
    return headings.map((match, at) => {
        const level = Number(match[1])
        const heading = visibleText(match[3]!)
        above.length = level - 1
        const parents = above.filter(Boolean)
        above[level - 1] = heading
        return {
            id: level === 1 ? link : `${link}#${match[2]}`,
            heading,
            parents,
            text: visibleText(html.slice(match.index + match[0].length, headings[at + 1]?.index)),
        }
    })
}

/** The guide's pages in a language: each one's address and file. */
function guideFiles(locale: Locale) {
    return GUIDE_PAGES.map((page) => {
        const link = localizedLink(page.link, locale)
        const relativePath = `${link.slice(1).replace(/\/$/, '/index')}.md`
        return { link, relativePath, file: path.join(SITE_DIR, relativePath) }
    })
}

export async function buildGuideIndex(locale: Locale): Promise<GuideIndex> {
    const md = await createMarkdownRenderer(SITE_DIR, markdownOptions)
    const pages = await Promise.all(
        guideFiles(locale).map(async ({ link, relativePath, file }) => {
            const source = await readFile(file, 'utf8')
            const html = md.render(source, { path: file, relativePath, cleanUrls: true })
            return splitSections(html, link)
        }),
    )
    return createGuideIndex(pages.flat())
}

/** Serves `virtual:guide-index/<language>`, a language's index as JSON text. */
export function guideSearchIndex(): Plugin {
    return {
        name: 'two-weeks:guide-search-index',
        resolveId: (id) => (id.startsWith(MODULE) ? `\0${id}` : undefined),
        async load(id, options) {
            if (!id.startsWith(`\0${MODULE}`)) return
            // The prerender never searches.
            if (options?.ssr) return `export default ''`
            const locale = LOCALE_CODES.find((code) => id === `\0${MODULE}${code}`)!
            // The dev server builds the index again after an edit to a page.
            for (const { file } of guideFiles(locale)) this.addWatchFile(file)
            return `export default ${JSON.stringify(JSON.stringify(await buildGuideIndex(locale)))}`
        },
    }
}
