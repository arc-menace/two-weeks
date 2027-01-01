// Each language's pages against the English ones. A changed English page fails here until its
// translations have the same sections, links and pictures (docs/build.md, "Languages").
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createMarkdownRenderer } from 'vitepress'
import { describe, expect, it } from 'vitest'
import { ENGLISH_ONLY, localizedLink, pageLink, TRANSLATIONS } from '../.vitepress/i18n/locales'
import { markEnglishOnlyLinks } from '../.vitepress/markdown'

const SITE = fileURLToPath(new URL('..', import.meta.url))
const md = await createMarkdownRenderer(SITE, { config: markEnglishOnlyLinks })

/** The page as VitePress reads it, without its frontmatter. */
function read(page: string) {
    const source = readFileSync(`${SITE}/${page}`, 'utf8').replace(/^---\n.*?\n---\n/s, '')
    const tokens = md.parse(source, { path: page, relativePath: page, cleanUrls: true })
    return {
        headings: tokens
            .filter(({ type }) => type === 'heading_open')
            .map((token) => `${token.tag}#${token.attrGet('id')}`),
        links: tokens
            .flatMap(({ children }) => children ?? [])
            // Each heading holds a link to itself, already compared above.
            .filter(
                (token) => token.type === 'link_open' && token.attrGet('class') !== 'header-anchor',
            )
            .map((token) => token.attrGet('href')!),
        pictures: tokens
            .flatMap(({ children }) => children ?? [])
            .filter((token) => token.type === 'image')
            .map((token) => token.attrGet('src')!),
    }
}

const guide = readdirSync(`${SITE}/guide`, { recursive: true }).map((file) => `guide/${file}`)
const top = readdirSync(SITE).filter((file) => file.endsWith('.md'))
const pages = [...top, ...guide].filter((page) => page.endsWith('.md'))
const translatedPages = pages.filter((page) => !ENGLISH_ONLY.includes(`/${page.slice(0, -3)}`))

describe.each(TRANSLATIONS)('the %s pages', (locale) => {
    it('are the English ones, less those kept in English', () => {
        const theirs = readdirSync(`${SITE}/${locale}`, { recursive: true })
            // Windows lists them with backslashes.
            .map((file) => String(file).replaceAll('\\', '/'))
            .filter((file) => file.endsWith('.md'))
        expect(theirs.sort()).toEqual([...translatedPages].sort())
    })

    it.each(translatedPages)('%s has the English headings, anchors, links and pictures', (page) => {
        const english = read(page)
        const translated = read(`${locale}/${page}`)
        // A translated heading ends in its English anchor, `{#like-this}`, so links to it hold.
        expect(translated.headings).toEqual(english.headings)
        expect(translated.pictures).toEqual(english.pictures)
        expect(translated.links.toSorted()).toEqual(
            english.links
                .map((href) => (href.startsWith('/') ? localizedLink(href, locale) : href))
                .toSorted(),
        )
    })
})

describe('a link to a page only English has', () => {
    const render = (relativePath: string) =>
        md.renderInline('See [Privacy](/privacy#ai) and [Docs](/guide/).', {
            relativePath,
            cleanUrls: true,
        })

    it('says so on a translated page, and nowhere else', () => {
        expect(render('fr/guide/ai.md')).toMatch(
            /<a href="\/privacy#ai" hreflang="en">Privacy \([^)]+\)<\/a> and <a href="\/guide\/">Docs<\/a>/,
        )
        expect(render('guide/ai.md')).toContain('<a href="/privacy#ai">Privacy</a>')
    })
})

// The build's dead-link check covers pages, not anchors.
describe('a link to a section', () => {
    it.each(['en', ...TRANSLATIONS] as const)('leads to one that exists (%s)', (locale) => {
        const files = locale === 'en' ? pages : translatedPages.map((page) => `${locale}/${page}`)
        const sections = new Map<string, string[]>()
        const sectionsOf = (link: string) => {
            if (!sections.has(link)) {
                const file = `${link.slice(1).replace(/(^|\/)$/, '$1index')}.md`
                sections.set(
                    link,
                    read(file).headings.map((heading) => heading.replace(/^h\d#/, '')),
                )
            }
            return sections.get(link)!
        }
        const dead = files.flatMap((file) =>
            read(file)
                .links.filter((href) => /^[/#]/.test(href) && href.includes('#'))
                .filter((href) => {
                    const [link, section] = href.split('#')
                    return !sectionsOf(link || pageLink(file)).includes(section!)
                })
                .map((href) => `${file}: ${href}`),
        )
        expect(dead).toEqual([])
    })
})
