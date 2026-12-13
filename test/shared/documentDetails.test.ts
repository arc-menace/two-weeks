// Reading and writing a document's header and letter keys for the Details panel (sc-412).
import { describe, expect, it } from 'vitest'
import {
    addressEntry,
    detailEntry,
    detailKeysFor,
    linksEntry,
    moved,
    needsDetails,
    readDetails,
} from '../../src/shared/documentDetails'
import { parseFrontMatter, withFrontMatterEntries } from '../../src/shared/documents'

const data = (yaml: string) => parseFrontMatter(`---\n${yaml}\n---\n`).data

describe('readDetails', () => {
    it('reads the one-line keys as text, numbers included, and missing ones as empty', () => {
        const details = readDetails(data('name: Jane Doe\nphone: 5550100\nrecipient: Pat'))

        expect(details.values.name).toBe('Jane Doe')
        expect(details.values.phone).toBe('5550100')
        expect(details.values.recipient).toBe('Pat')
        expect(details.values.email).toBe('')
    })

    it('reads every links form two-weeks.lua takes: bare url, text/url pair, markdown link', () => {
        const details = readDetails(
            data(
                [
                    'links:',
                    '  - https://jane.dev',
                    '  - text: GitHub',
                    '    url: https://github.com/jane',
                    '  - "[Blog](https://blog.jane.dev)"',
                ].join('\n'),
            ),
        )

        expect(details.links).toEqual([
            { label: '', url: 'https://jane.dev' },
            { label: 'GitHub', url: 'https://github.com/jane' },
            { label: 'Blog', url: 'https://blog.jane.dev' },
        ])
    })

    it('reads a single link or address line given without a list', () => {
        const details = readDetails(data('links: https://jane.dev\naddress: 1 Main St'))

        expect(details.links).toEqual([{ label: '', url: 'https://jane.dev' }])
        expect(details.address).toEqual(['1 Main St'])
    })

    it('reads nothing from no front matter', () => {
        expect(readDetails(null)).toMatchObject({ links: [], address: [] })
    })
})

describe('entries', () => {
    it('quotes a value only when YAML needs it, and removes the key when empty', () => {
        expect(detailEntry('name', ' Jane: Doe ')).toEqual(['name', ['name: "Jane: Doe"']])
        expect(detailEntry('location', 'Denver, CO')).toEqual([
            'location',
            ['location: Denver, CO'],
        ])
        expect(detailEntry('phone', '  ')).toEqual(['phone', []])
    })

    it('writes links as pairs or bare urls, dropping rows with no url', () => {
        expect(
            linksEntry([
                { label: 'GitHub', url: 'https://github.com/jane' },
                { label: 'Draft', url: ' ' },
                { label: '', url: 'https://jane.dev' },
            ]),
        ).toEqual([
            'links',
            [
                'links:',
                '  - text: GitHub',
                '    url: https://github.com/jane',
                '  - https://jane.dev',
            ],
        ])
        expect(linksEntry([{ label: 'x', url: '' }])).toEqual(['links', []])
    })

    it('writes address lines as a list, dropping blank ones', () => {
        expect(addressEntry(['1 Main St', ' ', 'Denver, CO 80202'])).toEqual([
            'address',
            ['address:', '  - 1 Main St', '  - Denver, CO 80202'],
        ])
    })

    it("keeps a CRLF file's line ends", () => {
        const content = '---\r\nkind: resume\r\nname: Jane\r\n---\r\n\r\n# Jane\r\n'
        const next = withFrontMatterEntries(content, [
            detailEntry('name', 'Jane Doe'),
            linksEntry([{ label: 'GitHub', url: 'https://github.com/jane' }]),
        ])

        expect(next).toBe(
            '---\r\nkind: resume\r\nname: Jane Doe\r\nlinks:\r\n  - text: GitHub\r\n' +
                '    url: https://github.com/jane\r\n---\r\n\r\n# Jane\r\n',
        )
    })

    it('round-trips a markdown link that would be a YAML flow sequence unquoted', () => {
        const content = '---\nkind: resume\n---\n\n# Jane\n'
        const next = withFrontMatterEntries(content, [
            linksEntry([{ label: '', url: '[GitHub](https://github.com/jane)' }]),
        ])!

        expect(readDetails(parseFrontMatter(next).data).links).toEqual([
            { label: 'GitHub', url: 'https://github.com/jane' },
        ])
    })
})

describe('needsDetails', () => {
    const details = (yaml: string) => readDetails(data(yaml))

    it('is true with no name or with a starter placeholder in the header', () => {
        expect(needsDetails(details('kind: resume'), 'resume')).toBe(true)
        expect(needsDetails(details('name: Your Name'), 'resume')).toBe(true)
        expect(needsDetails(details('name: Jane\nemail: you@example.com'), 'resume')).toBe(true)
    })

    it('is false once the header is the user’s own', () => {
        expect(needsDetails(details('name: Jane\nemail: jane@example.com'), 'resume')).toBe(false)
    })

    it("checks a cover letter's own fields and address lines for starter placeholders", () => {
        const own = 'name: Jane\nemail: jane@example.com\nrecipient: Hiring Manager\n'

        expect(needsDetails(details(`${own}company: Company Name`), 'cover-letter')).toBe(true)
        expect(needsDetails(details(`${own}address:\n  - 100 Main Street`), 'cover-letter')).toBe(
            true,
        )
        expect(needsDetails(details(`${own}company: Acme`), 'cover-letter')).toBe(false)
        // A resume shows no company field, so it doesn't count there.
        expect(needsDetails(details(`${own}company: Company Name`), 'resume')).toBe(false)
    })
})

describe('detailKeysFor', () => {
    it('adds the letter keys for a cover letter', () => {
        expect(detailKeysFor('resume')).toEqual(['name', 'email', 'phone', 'location'])
        expect(detailKeysFor('cover-letter')).toEqual([
            'name',
            'email',
            'phone',
            'location',
            'date',
            'recipient',
            'recipient-title',
            'company',
        ])
    })
})

describe('moved', () => {
    it('moves an item and ignores a move past either end', () => {
        expect(moved(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'c', 'b'])
        expect(moved(['a', 'b'], 0, -1)).toEqual(['a', 'b'])
    })
})
