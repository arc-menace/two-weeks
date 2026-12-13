// Which fonts template export may share (sc-417), from the font file's own license text.
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { fontLicense } from '../../../src/main/render/fontLicense'
import { EULA, fakeFont, fakeNameTable, OFL } from '../helpers/fonts'

const bundled = (file: string) =>
    readFile(fileURLToPath(new URL(`../../../typst-templates/fonts/${file}`, import.meta.url)))

describe('fontLicense', () => {
    it('counts an OFL font as open, with its family', () => {
        expect(fontLicense(fakeFont('Mine Serif'))).toEqual({ family: 'Mine Serif', open: true })
    })

    it.each([
        'Licensed under the Apache License, Version 2.0',
        'Fonts are (c) Bitstream (see below). DejaVu changes are in public domain.',
        'This font is licensed under the GUST Font License',
    ])('counts %s as open', (license) => {
        expect(fontLicense(fakeFont('F', license)).open).toBe(true)
    })

    it('counts an EULA font, or one with no license text, as licensed', () => {
        expect(fontLicense(fakeFont('Calibri', EULA))).toEqual({ family: 'Calibri', open: false })
        expect(fontLicense(fakeFont('Plain', null)).open).toBe(false)
    })

    it('counts a file that is not a font as licensed, with no family', () => {
        expect(fontLicense(Buffer.from('mine'))).toEqual({ family: null, open: false })
    })

    it('takes the US English family over a localized one, wherever it sits', () => {
        const font = fakeNameTable([
            { id: 1, text: 'Arial' },
            { id: 1, text: 'Ариал', language: 0x419 },
            { id: 13, text: EULA },
        ])
        expect(fontLicense(font).family).toBe('Arial')
    })

    it('skips a broken odd-length name but keeps the rest', () => {
        const font = fakeNameTable([
            { id: 1, text: 'Mine Serif' },
            { id: 1, bytes: Buffer.from([0, 0x41, 0]), language: 0x407 },
            { id: 13, text: OFL },
        ])
        expect(fontLicense(font)).toEqual({ family: 'Mine Serif', open: true })
    })

    it.each([
        ['Carlito-Regular.ttf', 'Carlito'],
        ['EBGaramond-Regular.ttf', 'EB Garamond'],
        ['LiberationSans-Regular.ttf', 'Liberation Sans'],
        ['SourceSans3-Regular.ttf', 'Source Sans 3'],
    ])('reads the bundled %s as open', async (file, family) => {
        expect(fontLicense(await bundled(file))).toEqual({ family, open: true })
    })
})
