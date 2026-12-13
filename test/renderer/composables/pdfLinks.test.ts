// The preview's link areas: which link annotations become links, and where they sit.
import { describe, expect, it } from 'vitest'
import { linkAreas, type ViewportLike } from '../../../src/composables/pdfLinks'

// Twice the size, y flipped on a 792-point page, as pdf.js does for a letter page.
const viewport: ViewportLike = {
    convertToViewportPoint: (x, y) => [x * 2, (792 - y) * 2],
}
const link = (url: unknown, rect: unknown = [100, 700, 200, 712]) => ({
    subtype: 'Link',
    url,
    rect,
})

describe('linkAreas', () => {
    it('places a link in CSS pixels, top left first', () => {
        expect(linkAreas([link('https://jane.dev')], viewport)).toEqual([
            { url: 'https://jane.dev', left: 200, top: 160, width: 200, height: 24 },
        ])
    })

    it.each([
        'http://jane.dev',
        'https://jane.dev',
        'mailto:jane@example.com',
        'MAILTO:jane@example.com',
    ])('keeps %s', (url) => {
        expect(linkAreas([link(url)], viewport).map((a) => a.url)).toEqual([url])
    })

    it.each(['javascript:alert(1)', 'file:///C:/secret', 'tel:555', '#page=2'])(
        'drops %s',
        (url) => {
            expect(linkAreas([link(url)], viewport)).toEqual([])
        },
    )

    it('drops other annotations and links with no url or rect', () => {
        const annotations = [
            { subtype: 'Widget', url: 'https://jane.dev', rect: [0, 0, 1, 1] },
            { subtype: 'Link', dest: 'page2', rect: [0, 0, 1, 1] },
            link('https://jane.dev', null),
            link('https://jane.dev', [1, 2]),
            null,
        ]
        expect(linkAreas(annotations, viewport)).toEqual([])
    })
})
