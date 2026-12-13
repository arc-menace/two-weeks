// The image store's shared rules: the asset url the renderer builds, the type
// table the sniffing in main is keyed off, the size caps, and the monogram
// fallback. The monogram must be stable, since it is what a company looks like
// until a logo arrives.
import { describe, expect, it } from 'vitest'
import {
    IMAGE_ASSET_HOST,
    IMAGE_ASSET_SCHEME,
    IMAGE_PICK_EXTENSIONS,
    IMAGE_TYPES,
    MAX_PICKED_IMAGE_BYTES,
    MAX_SCRAPED_IMAGE_BYTES,
    imageAssetSrc,
    monogramHue,
    monogramInitials,
} from '../../src/shared/imageAsset'

describe('imageAssetSrc', () => {
    it('points at the asset scheme and host', () => {
        expect(imageAssetSrc('acme.png')).toBe(
            `${IMAGE_ASSET_SCHEME}://${IMAGE_ASSET_HOST}/acme.png`,
        )
    })

    it.each([
        ['spaces', 'my logo.png', 'my%20logo.png'],
        ['a path separator', 'a/b.png', 'a%2Fb.png'],
        ['a parent directory', '../secret', '..%2Fsecret'],
        ['a query character', 'a?b.png', 'a%3Fb.png'],
        ['a hash', 'a#b.png', 'a%23b.png'],
        ['non-ascii text', 'café.png', 'caf%C3%A9.png'],
    ])('encodes %s in the file name', (_label, fileName, encoded) => {
        expect(imageAssetSrc(fileName)).toBe(`two-weeks-asset://image/${encoded}`)
    })

    it('always yields a url whose path is one segment', () => {
        const url = new URL(imageAssetSrc('a/b/../c d.png'))
        expect(url.pathname.slice(1).includes('/')).toBe(false)
    })
})

describe('IMAGE_TYPES', () => {
    it('gives every type a distinct mime', () => {
        const mimes = Object.values(IMAGE_TYPES).map((t) => t.mime)
        expect(new Set(mimes).size).toBe(mimes.length)
    })

    it.each(Object.entries(IMAGE_TYPES))(
        'describes %s with a sniffable signature',
        (_ext, type) => {
            if (type.magic === null) {
                expect(type.mime).toBe('image/svg+xml')
            } else {
                expect(type.magic.length).toBeGreaterThanOrEqual(3)
                expect(type.magic.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)).toBe(
                    true,
                )
            }
        },
    )

    it('has only svg without a magic number', () => {
        const unsniffable = Object.entries(IMAGE_TYPES)
            .filter(([, t]) => t.magic === null)
            .map(([ext]) => ext)
        expect(unsniffable).toEqual(['svg'])
    })
})

describe('IMAGE_PICK_EXTENSIONS', () => {
    it('offers every stored type', () => {
        for (const ext of Object.keys(IMAGE_TYPES)) {
            expect(IMAGE_PICK_EXTENSIONS).toContain(ext)
        }
    })

    it('adds jpeg as the only extension beyond the stored types', () => {
        const extras = IMAGE_PICK_EXTENSIONS.filter((e) => !(e in IMAGE_TYPES))
        expect(extras).toEqual(['jpeg'])
    })
})

describe('image size caps', () => {
    it('are positive whole byte counts', () => {
        for (const cap of [MAX_SCRAPED_IMAGE_BYTES, MAX_PICKED_IMAGE_BYTES]) {
            expect(Number.isInteger(cap) && cap > 0).toBe(true)
        }
    })

    it('are more generous for a file the user picked than for a scraped one', () => {
        expect(MAX_PICKED_IMAGE_BYTES).toBeGreaterThan(MAX_SCRAPED_IMAGE_BYTES)
    })
})

describe('monogramInitials', () => {
    it.each([
        ['one word', 'Acme', 'AC'],
        ['a one-letter word', 'a', 'A'],
        ['two words', 'Acme Corp', 'AC'],
        ['two lower-case words', 'acme corp', 'AC'],
        ['three words', 'Acme Corp Inc', 'AC'],
        ['two one-letter words', 'a b', 'AB'],
        ['extra internal whitespace', 'Acme    \t Corp', 'AC'],
        ['surrounding whitespace', '  Acme Corp  ', 'AC'],
        ['a single word with surrounding whitespace', '  acme ', 'AC'],
        ['an accented initial', 'élan vital', 'ÉV'],
        ['digits', '3M', '3M'],
        ['the first two capitals', 'Rolls-Royce', 'RR'],
        ['capitals inside one word', 'GitHub', 'GH'],
        ['capitals past punctuation', 'Corvane (Blue Harbor)', 'CB'],
        ['words without their punctuation', 'corvane (blue harbor)', 'CB'],
        ['only punctuation', '()', '?'],
        ['a leading emoji', '🚀 Rocket', '🚀R'],
        ['a trailing emoji', 'Rocket 🚀', 'R🚀'],
        ['a joined emoji in one word', '👩‍💻dev', '👩‍💻D'],
        ['a decomposed accent', 'e\u0301lan vital', 'E\u0301V'],
    ])('uses %s', (_label, name, expected) => {
        expect(monogramInitials(name)).toBe(expected)
    })

    it.each([
        ['an empty name', ''],
        ['a blank name', '   \t\n'],
    ])('falls back to a question mark for %s', (_label, name) => {
        expect(monogramInitials(name)).toBe('?')
    })
})

describe('monogramHue', () => {
    it.each([
        ['', 0],
        ['A', 65],
        ['a', 97],
        ['AB', 281],
    ])('hashes %j to %i', (name, expected) => {
        expect(monogramHue(name)).toBe(expected)
    })

    it('is the same every time for the same name', () => {
        expect(monogramHue('Acme Corp')).toBe(monogramHue('Acme Corp'))
    })

    it('differs for names that differ', () => {
        expect(monogramHue('Acme')).not.toBe(monogramHue('Globex'))
    })

    it.each(['Acme', 'Globex Corporation', 'x'.repeat(5000), '🚀 Rocket', 'élan', '日本語'])(
        'stays a whole degree between 0 and 359 for %j',
        (name) => {
            const hue = monogramHue(name)
            expect(Number.isInteger(hue) && hue >= 0 && hue < 360).toBe(true)
        },
    )
})
