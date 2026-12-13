// The two-weeks-asset:// handler against a real image store. It is the only door
// from the sandboxed renderer to files on disk, so it must serve cached images
// with the right type and headers and answer 404 for anything else, including
// attempts to step outside the image directory.
import { randomUUID } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { handleAssetRequest } from '../../../src/main/images/assetProtocol'
import { deleteImageFile, getImageDir, writeImage } from '../../../src/main/images/imageStore'
import { IMAGE_ASSET_SCHEME, imageAssetSrc } from '../../../src/shared/imageAsset'
import { setupTestDb } from '../helpers/db'

setupTestDb()

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>')

async function store(bytes: Uint8Array) {
    const result = await writeImage(randomUUID(), bytes)
    if (!result.ok) throw new Error(`fixture image refused: ${result.reason}`)
    return result.fileName
}

const get = (url: string) => handleAssetRequest(new Request(url))
const getImage = (fileName: string) => get(imageAssetSrc(fileName))

describe('handleAssetRequest', () => {
    describe('serving a cached image', () => {
        it('returns the stored bytes', async () => {
            const fileName = await store(PNG)
            const response = await getImage(fileName)
            expect(response.status).toBe(200)
            expect(new Uint8Array(await response.arrayBuffer())).toEqual(PNG)
        })

        it.each([
            ['png', PNG, 'image/png'],
            ['jpg', JPEG, 'image/jpeg'],
            ['svg', SVG, 'image/svg+xml'],
        ])('labels a %s with its content type', async (ext, bytes, mime) => {
            const fileName = await store(bytes)
            expect(fileName.endsWith(`.${ext}`)).toBe(true)
            const response = await getImage(fileName)
            expect(response.headers.get('content-type')).toBe(mime)
        })

        it('labels a file with an unrecognised extension as a generic download', async () => {
            const fileName = `${randomUUID()}-0123abcd.xyz`
            await writeFile(path.join(getImageDir(), fileName), PNG)
            const response = await getImage(fileName)
            expect(response.status).toBe(200)
            expect(response.headers.get('content-type')).toBe('application/octet-stream')
        })

        it('locks scripts out of the response and lets it cache forever', async () => {
            const response = await getImage(await store(SVG))
            expect(response.headers.get('content-security-policy')).toBe(
                "default-src 'none'; style-src 'unsafe-inline'",
            )
            expect(response.headers.get('cache-control')).toBe(
                'public, max-age=31536000, immutable',
            )
        })

        it('ignores a query string and a hash on the url', async () => {
            const fileName = await store(PNG)
            for (const suffix of ['?v=2', '?', '#top', '?a=b#c']) {
                const response = await get(`${imageAssetSrc(fileName)}${suffix}`)
                expect(response.status).toBe(200)
            }
        })

        it('serves a name written with a literal, unencoded url', async () => {
            const fileName = await store(PNG)
            const response = await get(`${IMAGE_ASSET_SCHEME}://image/${fileName}`)
            expect(response.status).toBe(200)
        })

        it('serves the replacement after an image is rewritten and the old one deleted', async () => {
            const ownerId = randomUUID()
            const first = await writeImage(ownerId, PNG)
            const second = await writeImage(ownerId, JPEG)
            if (!first.ok || !second.ok) throw new Error('fixture image refused')
            await deleteImageFile(first.fileName)
            expect((await getImage(first.fileName)).status).toBe(404)
            expect((await getImage(second.fileName)).status).toBe(200)
        })
    })

    describe('refusing everything else', () => {
        it('answers 404 with no body for a well-formed name that is not in the store', async () => {
            const response = await getImage(`${randomUUID()}-0123abcd.png`)
            expect(response.status).toBe(404)
            expect(response.body).toBeNull()
        })

        it('answers 404 for an empty name', async () => {
            expect((await get(`${IMAGE_ASSET_SCHEME}://image/`)).status).toBe(404)
            expect((await get(`${IMAGE_ASSET_SCHEME}://image`)).status).toBe(404)
        })

        it('answers 404 for a name that is not shaped like a stored image', async () => {
            await store(PNG)
            for (const name of ['test.db', 'passwd', 'x.png', '.png']) {
                expect((await getImage(name)).status).toBe(404)
            }
        })

        it('answers 404 for the database file even though it sits beside the images', async () => {
            const response = await get(`${IMAGE_ASSET_SCHEME}://image/..%2Ftest.db`)
            expect(response.status).toBe(404)
        })

        it.each([
            '..%2F',
            '..%2Fetc%2Fpasswd',
            '..%2F..%2Fetc%2Fpasswd',
            '%2E%2E%2Fetc%2Fpasswd',
            '..%5Cetc%5Cpasswd',
            '%2Fetc%2Fpasswd',
            '%2F%2Fetc%2Fpasswd',
            '../etc/passwd',
            '%252E%252E%252Fetc%252Fpasswd',
            'a%00.png',
        ])('answers 404 for the traversal attempt %s', async (name) => {
            const response = await get(`${IMAGE_ASSET_SCHEME}://image/${name}`)
            expect(response.status).toBe(404)
        })

        it.each(['%', '%E0%A4%A', '%zz.png'])(
            'answers 404 for the broken percent-encoding %s',
            async (name) => {
                expect((await get(`${IMAGE_ASSET_SCHEME}://image/${name}`)).status).toBe(404)
            },
        )

        it('answers 404 for a real stored name with a path or separator added', async () => {
            const fileName = await store(PNG)
            for (const variant of [
                `${fileName}/`,
                `%2F${fileName}`,
                `x%2F${fileName}`,
                `${encodeURIComponent(getImageDir())}%2F${fileName}`,
                `${fileName}%2F..%2F${fileName}`,
            ]) {
                const response = await get(`${IMAGE_ASSET_SCHEME}://image/${variant}`)
                expect(response.status, variant).toBe(404)
            }
        })

        it('answers 404 for a stored name under another host', async () => {
            const fileName = await store(PNG)
            for (const host of ['other', 'image.evil.com', 'images', 'image2']) {
                const response = await get(`${IMAGE_ASSET_SCHEME}://${host}/${fileName}`)
                expect(response.status, host).toBe(404)
            }
        })

        it('answers 404 when the image name is placed in the host instead of the path', async () => {
            const fileName = await store(PNG)
            expect((await get(`${IMAGE_ASSET_SCHEME}://${fileName}/`)).status).toBe(404)
            expect((await get(`${IMAGE_ASSET_SCHEME}://${fileName}`)).status).toBe(404)
        })

        it('answers 404 when the image name is only in the query string', async () => {
            const fileName = await store(PNG)
            const response = await get(`${IMAGE_ASSET_SCHEME}://image/?file=${fileName}`)
            expect(response.status).toBe(404)
        })

        it('answers 404 when the name sits behind an extra path segment', async () => {
            const fileName = await store(PNG)
            for (const prefix of ['images', 'a/b', '/']) {
                const response = await get(`${IMAGE_ASSET_SCHEME}://image/${prefix}/${fileName}`)
                expect(response.status, prefix).toBe(404)
            }
        })

        it('answers 404 for a name with the wrong case of the extension', async () => {
            const fileName = await store(PNG)
            const response = await getImage(fileName.replace('.png', '.PNG'))
            expect(response.status).toBe(404)
        })
    })
})

// The config can't import the constant, so it spells the scheme out.
describe('renderer CSP', () => {
    it('lets img-src load the asset scheme', async () => {
        const config = await readFile('config/vite.renderer.config.mts', 'utf8')
        expect(config).toContain(`img-src 'self' data: ${IMAGE_ASSET_SCHEME}:`)
    })

    it('lets img-src load object urls, which template thumbnails use', async () => {
        const config = await readFile('config/vite.renderer.config.mts', 'utf8')
        expect(config).toMatch(/"img-src [^"]* blob:/)
    })
})
