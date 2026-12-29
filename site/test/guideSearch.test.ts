import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildGuideIndex, splitSections } from '../.vitepress/guideSearch'
import {
    createGuideIndex,
    readGuideIndex,
    searchGuide,
    type GuideSection,
} from '../.vitepress/theme/search/guideIndex'

const english = await buildGuideIndex('en')
const links = (query: string) => searchGuide(english, query).map((result) => result.link)

const section = (id: string, text: string, heading = 'Heading'): GuideSection => ({
    id,
    heading,
    parents: ['Page'],
    text,
})
const find = (query: string, ...sections: GuideSection[]) =>
    searchGuide(createGuideIndex(sections), query)

describe('searching the guide', () => {
    it('finds the section that quotes a piece of UI text', () => {
        expect(links('Did this happen?')).toContain('/guide/home#answer-what-is-waiting-on-you')
        expect(links('"Set an application goal"')).toContain('/guide/home#check-your-goal')
    })

    it('leads to the page the section is on', () => {
        const dir = new URL('../guide/', import.meta.url)
        const pages = readdirSync(fileURLToPath(dir)).map((file) => file.replace(/\.md$/, ''))
        const results = searchGuide(english, 'application')
        expect(results.length).toBeGreaterThan(1)
        for (const { link, heading } of results) {
            const [page, anchor] = link.replace('/guide/', '').split('#')
            expect(pages).toContain(page || 'index')
            const source = readFileSync(new URL(`${page || 'index'}.md`, dir), 'utf8')
            const title = heading.map((part) => part.text).join('')
            expect(source).toMatch(new RegExp(`^#{${anchor ? '2,' : '1'}} `, 'm'))
            expect(source).toContain(title)
        }
    })

    it('searches a translation in its own language, with its own addresses', async () => {
        const french = await buildGuideIndex('fr')
        const results = searchGuide(french, 'candidature')
        expect(results.length).toBeGreaterThan(0)
        expect(results.every((result) => result.link.startsWith('/fr/guide/'))).toBe(true)
    })

    it('reads back in the browser as it was built', () => {
        const read = readGuideIndex(JSON.stringify(english))
        expect(searchGuide(read, 'ghosted')).toEqual(searchGuide(english, 'ghosted'))
        expect(searchGuide(read, 'ghosted')).not.toEqual([])
    })
})

describe('a search', () => {
    it('ignores case and accents, and finishes a half-typed word', () => {
        expect(find('PARAMETRES', section('a', 'Les paramètres'))).toHaveLength(1)
        expect(find('param', section('a', 'Les paramètres'))).toHaveLength(1)
    })

    it('puts the words as typed above the same words apart', () => {
        const apart = section('apart', 'Mark it. Mark it. Mark as you like, sent or not, sent.')
        const exact = section('exact', `Click "Mark as sent" ${'and carry on '.repeat(20)}`)
        expect(find('mark as sent', apart, exact).map((r) => r.link)).toEqual(['exact', 'apart'])
    })

    it('falls back to some of the words when no section has them all', () => {
        const found = find('how to import spreadsheets', section('a', 'Import spreadsheets here'))
        expect(found).toHaveLength(1)
    })

    it('finishes only the last word when the others are too short to tell apart', () => {
        const sections = [section('is', 'It is sent'), section('i', 'I sent it')]
        expect(find('i sen', ...sections).map((r) => r.link)).toEqual(['i'])
    })

    it('finds nothing for no words', () => {
        expect(find('  "?" ', section('a', 'What?'))).toEqual([])
    })

    it('shows the text around the match, marked, and where it was cut', () => {
        const [result] = find(
            'needle',
            section('a', `${'before '.repeat(40)}the Needle. ${'after '.repeat(40)}`),
        )
        const text = result.excerpt.map((part) => part.text).join('')
        expect(text).toMatch(/^… before .*the Needle\. after .* …$/)
        expect(result.excerpt.filter((part) => part.hit)).toEqual([{ text: 'Needle', hit: true }])
    })
})

describe('splitting a page', () => {
    const link = '/guide/page'

    it('gives each heading its text and the headings above it', () => {
        const html =
            '<h1 id="page" tabindex="-1">Page <a class="header-anchor" href="#page">#</a></h1><p>Top</p>' +
            '<h2 id="one">One</h2><h3 id="deep">Deep</h3><p>Down</p><h2 id="two">Two</h2><p>Last</p>'
        expect(splitSections(html, link)).toEqual([
            { id: link, heading: 'Page', parents: [], text: 'Top' },
            { id: `${link}#one`, heading: 'One', parents: ['Page'], text: '' },
            { id: `${link}#deep`, heading: 'Deep', parents: ['Page', 'One'], text: 'Down' },
            { id: `${link}#two`, heading: 'Two', parents: ['Page'], text: 'Last' },
        ])
    })

    it('keeps what a reader sees and drops what they do not', () => {
        const html =
            '<h2 id="a">Tom &amp; &quot;Jo&quot;</h2><!-- covers HOME-8 --><p>&lt;name&gt; and\n<b>bold</b></p>\n' +
            '<div class="language-md"><span class="lang">md</span><pre>&amp;lt;</pre></div>'
        expect(splitSections(html, link)[0]).toMatchObject({
            heading: 'Tom & "Jo"',
            text: '<name> and bold &lt;',
        })
    })
})
