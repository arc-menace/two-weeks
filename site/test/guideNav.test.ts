import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { pageLink } from '../.vitepress/i18n/locales'
import { GUIDE_PAGES, guideNeighbors } from '../.vitepress/theme/guide/nav'

// Recursive: a page in a subfolder gets the guide's layout too, so it has to be in the tree.
const files = readdirSync(fileURLToPath(new URL('../guide', import.meta.url)), { recursive: true })
    .map((file) => String(file).replaceAll('\\', '/'))
    .filter((file) => file.endsWith('.md'))
    .map((file) => pageLink(`guide/${file}`))

describe('the guide sidebar', () => {
    it('lists every page in site/guide/ once, and nothing else', () => {
        // A page left out can only be reached by its address; a link to no page is a 404.
        expect(GUIDE_PAGES.map((page) => page.link).sort()).toEqual(files.sort())
    })

    it('turns a page path into its clean url', () => {
        expect(pageLink('guide/index.md')).toBe('/guide/')
        expect(pageLink('guide/home.md')).toBe('/guide/home')
    })

    it('steps through the pages in order, stopping at each end', () => {
        const first = GUIDE_PAGES[0]
        const last = GUIDE_PAGES[GUIDE_PAGES.length - 1]
        expect(guideNeighbors(first.link)).toEqual({ prev: undefined, next: GUIDE_PAGES[1] })
        expect(guideNeighbors(last.link).next).toBeUndefined()
        expect(guideNeighbors(GUIDE_PAGES[1].link).prev).toBe(first)
        expect(guideNeighbors('/download')).toEqual({})
    })
})
