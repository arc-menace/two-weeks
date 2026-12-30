import { describe, expect, it } from 'vitest'
import { CATALOGS } from '../.vitepress/catalogs'
import {
    languageLinks,
    LOCALE_CODES,
    localeOf,
    localizedLink,
    pageLink,
    TRANSLATIONS,
    translationsOf,
    withoutLocale,
} from '../.vitepress/i18n/locales'
import { richParts } from '../.vitepress/i18n/RichText'

type Tree = { [key: string]: Tree | string | ((values: never) => string) }

/** Every entry by its dotted key, a function called with a stand-in for whatever it asks for. */
function entries(tree: Tree, prefix = ''): [key: string, text: string][] {
    return Object.entries(tree).flatMap(([key, value]) => {
        const name = `${prefix}${key}`
        if (typeof value === 'object') return entries(value, `${name}.`)
        if (typeof value === 'string') return [[name, value] as [string, string]]
        const values = new Proxy({}, { get: (_target, asked) => `[${String(asked)}]` })
        return [[name, value(values as never)] as [string, string]]
    })
}

const tags = (text: string) =>
    richParts(text)
        .flatMap(({ tag }) => tag ?? [])
        .sort()
const values = (text: string) => [...new Set(text.match(/\[\w+\]/g))].sort()

describe.each(TRANSLATIONS)('the %s catalog', (locale) => {
    const english = entries(CATALOGS.en)
    const translated = new Map(entries(CATALOGS[locale]))

    // Types say so too, but nothing in CI type-checks the site.
    it('has every key of the English one and no other', () => {
        expect([...translated.keys()].sort()).toEqual(english.map(([key]) => key).sort())
    })

    it('leaves nothing blank, and keeps the tags and values of each sentence', () => {
        const wrong = english.filter(([key, text]) => {
            const theirs = translated.get(key) ?? ''
            return (
                !theirs.trim() ||
                String(tags(theirs)) !== String(tags(text)) ||
                String(values(theirs)) !== String(values(text))
            )
        })
        expect(wrong.map(([key]) => key)).toEqual([])
    })
})

// The image's text is outlines, so a reworded headline leaves it behind: redraw assets/share-image/ too.
it.each(LOCALE_CODES)("the %s link-preview image repeats the home page's headline", (locale) => {
    const { site, home } = CATALOGS[locale]
    for (const line of Object.values(home.hero.title)) {
        const words = richParts(line).map(({ text }) => text)
        expect(site.shareImage).toContain(words.join('').replace(/[.,]$/, ''))
    }
})

describe('rich text', () => {
    it('splits a sentence at its tags, wherever they are', () => {
        expect(richParts('<b>A</b> then <a>b</a>.')).toEqual([
            { tag: 'b', text: 'A' },
            { text: ' then ' },
            { tag: 'a', text: 'b' },
            { text: '.' },
        ])
        expect(richParts('1 < 2')).toEqual([{ text: '1 < 2' }])
    })
})

describe('a page address', () => {
    it('gives its language, as a url or a file', () => {
        expect(localeOf('/fr/')).toBe('fr')
        expect(localeOf('/fr')).toBe('fr')
        expect(localeOf('es/guide/home.md')).toBe('es')
        expect(localeOf('/')).toBe('en')
        // Only a whole folder name is a language.
        expect(localeOf('/free')).toBe('en')
        expect(localeOf('/guide/fr/')).toBe('en')
    })

    it('goes to English and back', () => {
        expect(withoutLocale('de/index.md')).toBe('index.md')
        expect(withoutLocale('guide/home.md')).toBe('guide/home.md')
        expect(pageLink('de/guide/index.md')).toBe('/de/guide/')
        expect(localizedLink('/guide/home#today', 'de')).toBe('/de/guide/home#today')
        expect(localizedLink('/', 'en')).toBe('/')
    })

    it('stays English for a page only English has, whatever its fragment', () => {
        expect(localizedLink('/privacy', 'fr')).toBe('/privacy')
        expect(localizedLink('/privacy#this-website', 'fr')).toBe('/privacy#this-website')
        expect(translationsOf('license.md')).toEqual([{ locale: 'en', link: '/license' }])
    })
})

describe('the language menu', () => {
    const links = (relativePath: string, isNotFound = false) =>
        Object.fromEntries(
            languageLinks({ relativePath, isNotFound }).map(({ locale, link }) => [locale, link]),
        )

    it('leads to the same page in every language, from any of them', () => {
        const home = { en: '/', de: '/de/', es: '/es/', fr: '/fr/' }
        expect(links('index.md')).toEqual(home)
        expect(links('fr/index.md')).toEqual(home)
        expect(links('es/guide/home.md')).toEqual({
            en: '/guide/home',
            de: '/de/guide/home',
            es: '/es/guide/home',
            fr: '/fr/guide/home',
        })
    })

    it('leads to the home page of a language without the page', () => {
        expect(links('privacy.md')).toEqual({
            en: '/privacy',
            de: '/de/',
            es: '/es/',
            fr: '/fr/',
        })
        expect(links('fr/no/such.md', true)).toEqual({
            en: '/',
            de: '/de/',
            es: '/es/',
            fr: '/fr/',
        })
    })

    it('names every language in itself', () => {
        const names = languageLinks({ relativePath: 'index.md' }).map(({ name }) => name)
        expect(names).toEqual(['English', 'Deutsch', 'Español (México)', 'Français'])
        expect(names).toHaveLength(LOCALE_CODES.length)
    })
})
