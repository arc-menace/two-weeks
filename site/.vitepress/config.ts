import { fileURLToPath } from 'node:url'
import { defineConfig, type HeadConfig } from 'vitepress'
import { APP_SOURCE_DIRS, APP_SOURCE_PACKAGES, browserLookupRequests } from './appLookup'
import {
    LOCALES,
    localeOf,
    pageLink,
    TRANSLATIONS,
    translationsOf,
    withoutLocale,
} from './i18n/locales'
import { markEnglishOnlyLinks, textOf } from './markdown'
import { mirrorSecTickers } from './secTickers'
import { catalogFiles, CATALOGS, findCatalogFiles } from './catalogs'
import { writeSiteTexts } from './siteTexts'
import { REPO_URL } from './theme/github'
import { APPLY_STORED_THEME } from './theme/themeChoice'

const ORIGIN = 'https://two-weeks.net'
const EMAIL = 'contact@two-weeks.net'
// Umami Cloud's id for two-weeks.net (Settings, Websites). Empty leaves the tracker out of the build.
const UMAMI_WEBSITE_ID = '8ca07cc1-6421-48bd-af13-b790751fbbd6'
// Only the live site reports, so a local preview or a fork's Pages copy isn't counted.
const UMAMI: HeadConfig[] = UMAMI_WEBSITE_ID
    ? [
          [
              'script',
              {
                  defer: '',
                  src: 'https://cloud.umami.is/script.js',
                  'data-website-id': UMAMI_WEBSITE_ID,
                  'data-domains': new URL(ORIGIN).hostname,
              },
          ],
      ]
    : []

/** A page's address in every language, or none for a page only English has. */
function alternates(relativePath: string): { lang: string; url: string }[] {
    const pages = translationsOf(relativePath)
    if (pages.length < 2) return []
    return [
        ...pages.map(({ locale, link }) => ({
            lang: LOCALES[locale].hreflang as string,
            url: link,
        })),
        // Everyone else gets English.
        { lang: 'x-default', url: pages[0]!.link },
    ]
}

/** A sitemap address (`fr/guide/home`, `guide/`) as its path under site/. */
const sitemapPage = (url: string) => `${url.replace(/(^|\/)$/, '$1index')}.md`

export default defineConfig({
    lang: LOCALES.en.lang,
    title: 'two weeks',
    description: CATALOGS.en.site.description,
    // The page's language on <html> and its fallback description. No links or menus: the theme has
    // its own (i18n/locales.ts).
    locales: {
        root: { label: LOCALES.en.name, lang: LOCALES.en.lang },
        ...Object.fromEntries(
            TRANSLATIONS.map((locale) => [
                locale,
                {
                    label: LOCALES[locale].name,
                    lang: LOCALES[locale].lang,
                    description: CATALOGS[locale].site.description,
                },
            ]),
        ),
    },
    cleanUrls: true,
    // The theme has its own toggle (theme/ThemeToggle.vue): VitePress's works by a class, which
    // would leave a visitor without JS in light whatever their OS says.
    appearance: false,
    sitemap: {
        hostname: ORIGIN,
        // Each page lists its translations, as its head does. VitePress's own list lacks x-default.
        transformItems: (items) =>
            items.map((item) => ({ ...item, links: alternates(sitemapPage(item.url)) })),
    },
    head: [
        // Before the stylesheet arrives, the browser paints the canvas for these schemes. The
        // script must stay right after it: it narrows the meta to a stored choice.
        ['meta', { name: 'color-scheme', content: 'light dark' }],
        ['script', {}, APPLY_STORED_THEME],
        ['link', { rel: 'icon', href: '/favicon.ico', sizes: '48x48' }],
        ['link', { rel: 'icon', href: '/icon.svg', type: 'image/svg+xml' }],
        ['link', { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }],
        ['link', { rel: 'manifest', href: '/manifest.webmanifest' }],
        [
            'meta',
            { name: 'theme-color', content: '#ffffff', media: '(prefers-color-scheme: light)' },
        ],
        [
            'meta',
            { name: 'theme-color', content: '#14181a', media: '(prefers-color-scheme: dark)' },
        ],
        ...UMAMI,
    ],
    themeConfig: {
        github: REPO_URL,
        email: EMAIL,
    },
    // The download page is a component, so its title comes from the catalog with the rest of it.
    transformPageData(pageData) {
        const { relativePath } = pageData
        if (withoutLocale(relativePath) !== 'download.md') return
        const { pageTitle, pageDescription } = CATALOGS[localeOf(relativePath)].download
        return { title: pageTitle, description: pageDescription }
    },
    transformHead({ pageData, title, description, assets }) {
        // The headings and body text above the fold are Figtree; without this the font is only
        // found once the stylesheet has been read.
        const font = assets.find((file) => /figtree-latin-wght-normal\.[\w-]+\.woff2$/.test(file))
        const preload: HeadConfig[] = font
            ? [
                  [
                      'link',
                      {
                          rel: 'preload',
                          href: font,
                          as: 'font',
                          type: 'font/woff2',
                          crossorigin: '',
                      },
                  ],
              ]
            : []
        if (pageData.isNotFound) return preload
        const { relativePath } = pageData
        const locale = localeOf(relativePath)
        const url = `${ORIGIN}${pageLink(relativePath)}`
        const translations = alternates(relativePath)
        const catalog = catalogFiles[locale]
        if (catalog) preload.push(['link', { rel: 'modulepreload', href: `/${catalog}` }])
        return [
            ...preload,
            ['link', { rel: 'canonical', href: url }],
            ...translations.map(({ lang, url }): HeadConfig => [
                'link',
                { rel: 'alternate', hreflang: lang, href: `${ORIGIN}${url}` },
            ]),
            ['meta', { property: 'og:type', content: 'website' }],
            ['meta', { property: 'og:site_name', content: 'two weeks' }],
            ['meta', { property: 'og:locale', content: LOCALES[locale].og }],
            ['meta', { property: 'og:title', content: title }],
            ['meta', { property: 'og:description', content: description }],
            ['meta', { property: 'og:url', content: url }],
            ['meta', { property: 'og:image', content: `${ORIGIN}/og.png` }],
            ['meta', { property: 'og:image:width', content: '1200' }],
            ['meta', { property: 'og:image:height', content: '630' }],
            ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
        ]
    },
    transformHtml(html, _file, { page, content }) {
        // VitePress ships 404.html with an empty body; put the rendered page back so it works without JS.
        if (page === '404.md')
            return html.replace('<div id="app"></div>', `<div id="app">${content}</div>`)
    },
    // The home page imports the lookup (theme/demo/lookup.ts, most of its script) only when a
    // visitor uses it, but VitePress preloads every chunk a page can reach. A link turned away here
    // still ships as rel="prefetch", fetched in idle time.
    shouldPreload: (link) => !/(^|\/)lookup\.[\w-]+\.js$/.test(link),
    buildEnd: async (site) => {
        await writeSiteTexts(site.outDir, {
            origin: ORIGIN,
            description: CATALOGS.en.site.description,
            email: EMAIL,
        })
        await mirrorSecTickers(site.outDir)
    },
    markdown: {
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
        },
    },
    // <search> is newer than Vue's list of HTML elements, which would look for a component.
    vue: { template: { compilerOptions: { isCustomElement: (tag) => tag === 'search' } } },
    vite: {
        plugins: [browserLookupRequests(), findCatalogFiles()],
        // Resolved from site/, whichever file imports them.
        resolve: { dedupe: APP_SOURCE_PACKAGES },
        // The lookup is imported on first use, so the dev server only finds tldts then and
        // reloads the page to bundle it, wiping the lookup the visitor just started.
        optimizeDeps: { include: ['tldts'] },
        // The site imports the app's logo, icons and lookup sources directly, so there is one copy.
        server: {
            fs: {
                allow: [
                    fileURLToPath(new URL('../../src/assets/logo', import.meta.url)),
                    fileURLToPath(new URL('../../src/assets/icons', import.meta.url)),
                    ...APP_SOURCE_DIRS,
                ],
            },
        },
    },
})
