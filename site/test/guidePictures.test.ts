import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createMarkdownRenderer } from 'vitepress'
import { describe, expect, it } from 'vitest'
import { parsePicture, PICTURE_THEMES, PICTURES_DIR, webpSize } from '../.vitepress/guidePictures'
import { LOCALE_CODES, localizedLink } from '../.vitepress/i18n/locales'
import { markdownOptions } from '../.vitepress/markdown'

const SITE = fileURLToPath(new URL('..', import.meta.url))
const md = await createMarkdownRenderer(SITE, markdownOptions)
const render = (source: string, relativePath = 'guide/home.md') =>
    md.render(source, { path: relativePath, relativePath, cleanUrls: true })

describe('a picture in the guide', () => {
    it('is a screenshot for each theme, in the page’s language, that opens at full size', () => {
        const html = render('![Ma "semaine"](shot:home)', 'fr/guide/home.md')
        for (const theme of PICTURE_THEMES) {
            const file = `/guide/fr/home-${theme}.webp`
            expect(html).toMatch(
                new RegExp(
                    `<a class="picture only-${theme}" href="${file}"[^>]*><img src="${file}" width="\\d+" height="\\d+" alt="Ma &quot;semaine&quot;"`,
                ),
            )
        }
    })

    it('is a clip that waits to be played', () => {
        const html = render('![Adding one](clip:add-from-link)')
        expect(html).toContain('src="/guide/en/add-from-link-dark.mp4"')
        expect(html).toContain('poster="/guide/en/add-from-link-dark.webp"')
        expect(html).toContain('aria-label="Adding one" controls')
        expect(html).not.toContain('autoplay')
    })

    it('fails the build when its file is missing', () => {
        expect(() => render('![Nothing](shot:no-such-shot)')).toThrow('no-such-shot')
    })

    it('leaves any other image alone', () => {
        expect(render('![A logo](/logo.png)')).toContain('<img src="/logo.png" alt="A logo"')
    })
})

describe('webpSize', () => {
    it('refuses a file it can’t measure', () => {
        expect(() => webpSize(Buffer.alloc(40))).toThrow('Not a WebP')
    })
})

// Each run of `npm run guide:shots` writes every file, so a dropped picture would stay in the repo.
describe.each(LOCALE_CODES)('the %s pictures', (locale) => {
    it('are the ones its pages show, each in both themes', () => {
        const folder = `${SITE}${localizedLink('/guide/', locale)}`
        const shown = readdirSync(folder)
            .filter((file) => file.endsWith('.md'))
            .flatMap((file) => [
                ...readFileSync(`${folder}${file}`, 'utf8').matchAll(
                    /\]\(((?:shot|clip):[^)]+)\)/g,
                ),
            ])
            .map((match) => parsePicture(match[1]!)!)
            .flatMap(({ kind, name }) =>
                PICTURE_THEMES.flatMap((theme) => [
                    `${name}-${theme}.webp`,
                    ...(kind === 'clip' ? [`${name}-${theme}.mp4`] : []),
                ]),
            )
        expect(readdirSync(`${PICTURES_DIR}${locale}`).sort()).toEqual([...new Set(shown)].sort())
    })
})
