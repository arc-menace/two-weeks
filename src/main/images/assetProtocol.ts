// The two-weeks-asset:// handler. main.ts registers it; electron-free so tests can call it.
import { IMAGE_ASSET_HOST, IMAGE_TYPES } from '../../shared/imageAsset'
import { readImage } from './imageStore'

/** Serves the image cache. readImage() only accepts a bare file name, so no url
 *  can reach outside the directory. */
export async function handleAssetRequest(request: Request): Promise<Response> {
    const url = new URL(request.url)
    if (url.host !== IMAGE_ASSET_HOST) return new Response(null, { status: 404 })

    let fileName: string
    try {
        fileName = decodeURIComponent(url.pathname.replace(/^\//, ''))
    } catch {
        return new Response(null, { status: 404 })
    }
    const bytes = await readImage(fileName)
    if (!bytes) return new Response(null, { status: 404 })

    const ext = fileName.slice(fileName.lastIndexOf('.') + 1)
    const mime = IMAGE_TYPES[ext as keyof typeof IMAGE_TYPES]?.mime
    return new Response(bytes, {
        headers: {
            'content-type': mime ?? 'application/octet-stream',
            // Belt and braces for SVG: it is only ever rendered through
            // <img>, where script cannot run, and this says so at the
            // response too in case that ever changes.
            'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
            // Names carry a nonce, so a given url's bytes never change.
            'cache-control': 'public, max-age=31536000, immutable',
        },
    })
}
