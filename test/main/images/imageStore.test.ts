// The on-disk image cache: what counts as an image (sniffed from bytes, never
// from a name or Content-Type), the size caps, replacement, and the name guard
// that keeps the asset protocol inside the image directory.
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
    deleteImageFile,
    getImageDir,
    importImageFile,
    initImageStore,
    pickFailureMessage,
    readImage,
    sniffImageExtension,
    writeImage,
    type ImageWriteResult,
} from '../../../src/main/images/imageStore'
import {
    IMAGE_PICK_EXTENSIONS,
    MAX_PICKED_IMAGE_BYTES,
    MAX_SCRAPED_IMAGE_BYTES,
} from '../../../src/shared/imageAsset'
import { tm } from '../../../src/i18n'
import { setupTestDb, testDir } from '../helpers/db'
import { PNG_BYTES } from '../helpers/factories'

setupTestDb()

beforeEach(async () => {
    await rm(getImageDir(), { recursive: true, force: true })
})

const bytes = (...values: number[]) => new Uint8Array(values)
const text = (value: string) => new TextEncoder().encode(value)
const riff = (tag: string) => bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, ...text(tag))
const JPEG_BYTES = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10)
const GIF_BYTES = text('GIF89a\x01\x00\x01\x00')
const WEBP_BYTES = riff('WEBP')
const ICO_BYTES = bytes(0, 0, 1, 0, 1, 0)
const SVG_BYTES = text('<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>')

const files = () => readdir(getImageDir())
const sameBytes = (actual: Uint8Array | null, expected: Uint8Array) =>
    actual !== null && Buffer.compare(actual, expected) === 0

/** A PNG header padded to `size` bytes. */
const filled = (size: number) => {
    const out = new Uint8Array(size)
    out.set(PNG_BYTES)
    return out
}

describe('sniffImageExtension', () => {
    it.each([
        ['png', PNG_BYTES],
        ['jpg', JPEG_BYTES],
        ['gif', GIF_BYTES],
        ['webp', WEBP_BYTES],
        ['ico', ICO_BYTES],
        ['svg', SVG_BYTES],
    ])('recognises %s from its bytes', (ext, data) => {
        expect(sniffImageExtension(data)).toBe(ext)
    })

    it('does not take a RIFF container that is not WebP, such as a wav', () => {
        expect(sniffImageExtension(riff('WAVE'))).toBeNull()
    })

    it('does not take a bare RIFF header too short to carry the WEBP tag', () => {
        expect(sniffImageExtension(bytes(0x52, 0x49, 0x46, 0x46))).toBeNull()
    })

    it.each([
        ['empty input', new Uint8Array()],
        ['a truncated PNG signature', bytes(0x89, 0x50)],
        ['plain text', text('hello world')],
        ['an HTML page', text('<!doctype html><html><body><svg></svg></body></html>')],
        ['a zip file', bytes(0x50, 0x4b, 0x03, 0x04, 0, 0)],
        ['an ico header with the wrong image type byte', bytes(0, 0, 2, 0)],
    ])('rejects %s', (_label, data) => {
        expect(sniffImageExtension(data)).toBeNull()
    })

    describe('svg', () => {
        it.each([
            ['an xml prolog', '<?xml version="1.0" encoding="UTF-8"?>\n<svg width="1"/>'],
            ['leading whitespace', '\n  \t<svg viewBox="0 0 1 1"></svg>'],
            ['a comment before the root', '<!-- made by hand -->\n<svg></svg>'],
            ['a prolog and a comment', '<?xml version="1.0"?><!-- c --><svg></svg>'],
            ['a doctype', '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "x.dtd"><svg></svg>'],
            [
                'a stylesheet instruction after the prolog',
                '<?xml version="1.0"?>\n<?xml-stylesheet type="text/css" href="a.css"?>\n<svg></svg>',
            ],
            [
                'instructions and comments in any order',
                '<?xml version="1.0"?><!-- a -->\n<?xml-stylesheet href="a.css"?> <!-- b --><?app c?><svg></svg>',
            ],
            [
                'an instruction after a comment with no prolog',
                '<!-- a --><?xml-stylesheet href="a.css"?><svg></svg>',
            ],
            ['an upper-case tag', '<SVG xmlns="http://www.w3.org/2000/svg"></SVG>'],
        ])('accepts %s', (_label, source) => {
            expect(sniffImageExtension(text(source))).toBe('svg')
        })

        it.each([
            ['an xml document that is not svg', '<?xml version="1.0"?><html><svg></svg></html>'],
            ['a tag that only starts with svg', '<svgfoo></svgfoo>'],
            ['markup with the svg nested inside', '<div><svg></svg></div>'],
            ['text between a comment and the root', '<!-- a --> text --><svg></svg>'],
            ['text between an instruction and the root', '<?xml?> text ?><svg></svg>'],
        ])('rejects %s', (_label, source) => {
            expect(sniffImageExtension(text(source))).toBeNull()
        })

        it('accepts several comments before the root', () => {
            expect(sniffImageExtension(text('<!-- a --><!-- b -->\n<!----><svg></svg>'))).toBe(
                'svg',
            )
        })

        // Backtracking doubled the time per repeat: 28 took seconds, 72 fit in the head
        it.each([
            ['comments', '<!--' + '--><!--'.repeat(28)],
            ['instructions and comments', '<?a?><!---->'.repeat(30)],
        ])('rejects a run of %s with no root without stalling', (_label, source) => {
            const start = performance.now()
            expect(sniffImageExtension(text(source))).toBeNull()
            expect(performance.now() - start).toBeLessThan(500)
        })

        it('only looks for the root in the first 512 bytes', () => {
            const late = `<!--${'x'.repeat(600)}--><svg></svg>`
            expect(sniffImageExtension(text(late))).toBeNull()
        })

        it('does not sanitise: a script in the svg is stored as written', async () => {
            const evil = text(
                '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
            )
            const result = await writeImage(randomUUID(), evil)
            if (!result.ok) throw new Error('write should succeed')

            expect(result.fileName.endsWith('.svg')).toBe(true)
            expect(sameBytes(await readImage(result.fileName), evil)).toBe(true)
        })
    })
})

describe('writeImage', () => {
    it('writes <owner>-<nonce>.<ext> with the bytes untouched', async () => {
        const owner = randomUUID()
        const result = await writeImage(owner, JPEG_BYTES)
        if (!result.ok) throw new Error('write should succeed')

        expect(result.fileName).toMatch(new RegExp(`^${owner}-[0-9a-f]{8}\\.jpg$`))
        const stored = await readFile(path.join(getImageDir(), result.fileName))
        expect(sameBytes(stored, JPEG_BYTES)).toBe(true)
    })

    it('names the extension after the sniffed type', async () => {
        const result = await writeImage(randomUUID(), WEBP_BYTES)
        if (!result.ok) throw new Error('write should succeed')
        expect(result.fileName.endsWith('.webp')).toBe(true)
    })

    it('creates the image directory when it does not exist yet', async () => {
        expect(existsSync(getImageDir())).toBe(false)
        expect((await writeImage(randomUUID(), PNG_BYTES)).ok).toBe(true)
        expect(existsSync(getImageDir())).toBe(true)
    })

    it('refuses empty input', async () => {
        expect(await writeImage(randomUUID(), new Uint8Array())).toEqual({
            ok: false,
            reason: 'empty',
        })
    })

    it('refuses bytes that are not an image, and writes nothing', async () => {
        const result = await writeImage(randomUUID(), text('not an image at all'))
        expect(result).toEqual({ ok: false, reason: 'unsupported' })
        expect(existsSync(getImageDir())).toBe(false)
    })

    it('accepts exactly the scrape cap and refuses one byte more', async () => {
        const owner = randomUUID()
        expect((await writeImage(owner, filled(MAX_SCRAPED_IMAGE_BYTES))).ok).toBe(true)
        expect(await writeImage(owner, filled(MAX_SCRAPED_IMAGE_BYTES + 1))).toEqual({
            ok: false,
            reason: 'too-large',
            size: MAX_SCRAPED_IMAGE_BYTES + 1,
            limit: MAX_SCRAPED_IMAGE_BYTES,
        })
    })

    it('uses the limit it is given', async () => {
        expect(await writeImage(randomUUID(), filled(100), 50)).toEqual({
            ok: false,
            reason: 'too-large',
            size: 100,
            limit: 50,
        })
        expect((await writeImage(randomUUID(), filled(100), 100)).ok).toBe(true)
    })

    it('checks size before type, so an oversized non-image reports too-large', async () => {
        const result = await writeImage(randomUUID(), new Uint8Array(100), 10)
        expect(result).toMatchObject({ ok: false, reason: 'too-large' })
    })

    it('writes a new name for the same owner and leaves the older file for the caller', async () => {
        const owner = randomUUID()
        const first = await writeImage(owner, PNG_BYTES)
        const second = await writeImage(owner, JPEG_BYTES)
        if (!first.ok || !second.ok) throw new Error('writes should succeed')

        expect(first.fileName).not.toBe(second.fileName)
        expect((await files()).sort()).toEqual([first.fileName, second.fileName].sort())
    })

    it('leaves the existing image alone when the replacement is refused', async () => {
        const owner = randomUUID()
        const first = await writeImage(owner, PNG_BYTES)
        await writeImage(owner, text('nope'))
        if (!first.ok) throw new Error('write should succeed')
        expect(await files()).toEqual([first.fileName])
    })
})

describe('importImageFile', () => {
    async function source(name: string, data: Uint8Array) {
        const file = path.join(testDir(), name)
        await writeFile(file, data)
        return file
    }

    it('imports a file the user picked', async () => {
        const result = await importImageFile(randomUUID(), await source('pick.png', PNG_BYTES))
        expect(result.ok).toBe(true)
        expect(await files()).toHaveLength(1)
    })

    it('allows a file past the scrape cap, up to the picked cap', async () => {
        const size = MAX_SCRAPED_IMAGE_BYTES + 1024
        const result = await importImageFile(randomUUID(), await source('big.png', filled(size)))
        expect(result.ok).toBe(true)
    })

    it('refuses a file past the picked cap', async () => {
        const size = MAX_PICKED_IMAGE_BYTES + 1
        const result = await importImageFile(randomUUID(), await source('huge.png', filled(size)))
        expect(result).toMatchObject({
            ok: false,
            reason: 'too-large',
            limit: MAX_PICKED_IMAGE_BYTES,
        })
    })

    it('trusts the bytes, not the extension of the picked file', async () => {
        const fake = await importImageFile(randomUUID(), await source('pretend.png', text('hi')))
        expect(fake).toEqual({ ok: false, reason: 'unsupported' })

        const real = await importImageFile(randomUUID(), await source('photo.txt', JPEG_BYTES))
        if (!real.ok) throw new Error('import should succeed')
        expect(real.fileName.endsWith('.jpg')).toBe(true)
    })

    it('rejects when the file cannot be read', async () => {
        await expect(
            importImageFile(randomUUID(), path.join(testDir(), 'missing.png')),
        ).rejects.toThrow()
    })
})

describe('pickFailureMessage', () => {
    const message = (failure: ImageWriteResult) => {
        if (failure.ok) throw new Error('expected a failure')
        return tm(pickFailureMessage(failure, 'photo'))
    }

    it('says a file is empty', () => {
        expect(message({ ok: false, reason: 'empty' })).toBe('That file is empty.')
    })

    it('reports the real size and limit when a file is too large', () => {
        const result = message({
            ok: false,
            reason: 'too-large',
            size: 3 * 1024 * 1024,
            limit: 2 * 1024 * 1024,
        })
        expect(result).toContain('3.0MB')
        expect(result).toContain('2.0MB')
        expect(result).toContain('photo')
    })

    it('lists the accepted formats when the type is wrong', () => {
        const result = message({ ok: false, reason: 'unsupported' })
        expect(result).toContain('photo')
        for (const ext of IMAGE_PICK_EXTENSIONS) expect(result).toContain(ext)
    })
})

describe('readImage', () => {
    const name = (ext = 'png') => `${randomUUID()}-ab12cd34.${ext}`

    async function stored(fileName: string, data: Uint8Array = PNG_BYTES) {
        await mkdir(getImageDir(), { recursive: true })
        await writeFile(path.join(getImageDir(), fileName), data)
        return fileName
    }

    it('returns the bytes of a file the store wrote', async () => {
        const result = await writeImage(randomUUID(), JPEG_BYTES)
        if (!result.ok) throw new Error('write should succeed')
        expect(sameBytes(await readImage(result.fileName), JPEG_BYTES)).toBe(true)
    })

    it('returns null for a well-formed name with no file', async () => {
        await stored(name())
        expect(await readImage(name())).toBeNull()
    })

    it('returns null before the image directory exists', async () => {
        expect(existsSync(getImageDir())).toBe(false)
        expect(await readImage(name())).toBeNull()
    })

    it('returns null for a file in the directory that the store did not name', async () => {
        await stored('secret.txt', text('secret'))
        await stored('logo.png')
        expect(await readImage('secret.txt')).toBeNull()
        expect(await readImage('logo.png')).toBeNull()
    })

    it.each([
        ['an empty name', ''],
        ['a parent traversal', '../x'],
        ['a deeper traversal', '../../etc/passwd'],
        ['a posix absolute path', '/etc/passwd'],
        ['a windows absolute path', 'C:\\Windows\\win.ini'],
        ['a backslash traversal', '..\\x.png'],
        ['a dot', '.'],
        ['a trailing newline', `${randomUUID()}-ab12cd34.png\n`],
        ['an upper-case extension', `${randomUUID()}-ab12cd34.PNG`],
        ['a short owner id', 'abc-ab12cd34.png'],
        ['a nonce that is not 8 hex digits', `${randomUUID()}-ab12.png`],
    ])('returns null for %s', async (_label, fileName) => {
        await stored(name())
        expect(await readImage(fileName)).toBeNull()
    })

    it('does not follow a traversal to a well-named file outside the directory', async () => {
        const outside = name()
        await writeFile(path.join(path.dirname(getImageDir()), outside), PNG_BYTES)
        await mkdir(getImageDir(), { recursive: true })

        expect(await readImage(`../${outside}`)).toBeNull()
        expect(await readImage(path.join(path.dirname(getImageDir()), outside))).toBeNull()
    })

    it('does not read through a subdirectory path', async () => {
        const fileName = name()
        await mkdir(path.join(getImageDir(), 'sub'), { recursive: true })
        await writeFile(path.join(getImageDir(), 'sub', fileName), PNG_BYTES)
        expect(await readImage(`sub/${fileName}`)).toBeNull()
    })
})

describe('deleteImageFile', () => {
    async function put(fileName: string) {
        await mkdir(getImageDir(), { recursive: true })
        await writeFile(path.join(getImageDir(), fileName), PNG_BYTES)
    }

    it('removes the one file and no other of the same owner', async () => {
        const a = randomUUID()
        await put(`${a}-11111111.png`)
        await put(`${a}-22222222.jpg`)

        await deleteImageFile(`${a}-11111111.png`)
        expect(await files()).toEqual([`${a}-22222222.jpg`])
    })

    it('ignores a name the store did not hand out', async () => {
        await put('notes.png')
        await deleteImageFile('notes.png')
        await deleteImageFile(`../${randomUUID()}-11111111.png`)
        expect(await files()).toEqual(['notes.png'])
    })

    it('is a no-op for null or a missing file', async () => {
        await expect(deleteImageFile(null)).resolves.toBeUndefined()
        await expect(deleteImageFile(`${randomUUID()}-11111111.png`)).resolves.toBeUndefined()
    })
})

describe('initImageStore', () => {
    it('returns the directory it was given', () => {
        const dir = getImageDir()
        expect(initImageStore(dir)).toBe(dir)
    })

    it('makes getImageDir throw until the store has been initialised', async () => {
        vi.resetModules()
        const fresh = await import('../../../src/main/images/imageStore')
        expect(() => fresh.getImageDir()).toThrow(/not initialized/)
    })
})
