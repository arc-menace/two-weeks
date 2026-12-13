import { fileURLToPath } from 'node:url'
import { defineConfig, type HeadConfig } from 'vitepress'
import { APP_SOURCE_DIRS, APP_SOURCE_PACKAGES, browserLookupRequests } from './appLookup'
import { mirrorSecTickers } from './secTickers'
import { writeSiteTexts } from './siteTexts'
import { REPO_URL } from './theme/github'
import { APPLY_STORED_THEME } from './theme/themeChoice'

const ORIGIN = 'https://two-weeks.net'
const DESCRIPTION =
    'A free, open source desktop app for your job search: track applications, build resumes and look up companies. No account, no subscription, and AI is optional.'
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

export default defineConfig({
    lang: 'en-US',
    title: 'two weeks',
    description: DESCRIPTION,
    cleanUrls: true,
    // The theme has its own toggle (theme/ThemeToggle.vue): VitePress's works by a class, which
    // would leave a visitor without JS in light whatever their OS says.
    appearance: false,
    sitemap: { hostname: ORIGIN },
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
        const url = `${ORIGIN}/${pageData.relativePath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '')}`
        return [
            ...preload,
            ['link', { rel: 'canonical', href: url }],
            ['meta', { property: 'og:type', content: 'website' }],
            ['meta', { property: 'og:site_name', content: 'two weeks' }],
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
            description: DESCRIPTION,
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
            md.renderer.rules.table_open = () =>
                '<div class="table-scroll" role="region" aria-label="Table" tabindex="0"><table>\n'
            md.renderer.rules.table_close = () => '</table></div>\n'
        },
    },
    // <search> is newer than Vue's list of HTML elements, which would look for a component.
    vue: { template: { compilerOptions: { isCustomElement: (tag) => tag === 'search' } } },
    vite: {
        plugins: [browserLookupRequests()],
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
