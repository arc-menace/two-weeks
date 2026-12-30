/**
 * The on-disk cache of images: company logos and contact photos, in one
 * directory. Owner ids are uuids, so the two kinds cannot collide on a name.
 *
 * Like src/db, this takes its directory from the caller rather than asking
 * electron for userData, so the module stays free of electron and can be driven
 * from a plain node script or test. main.ts is what knows the real location.
 */
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { formatNumber, type Message } from '../../i18n'
import {
    IMAGE_PICK_EXTENSIONS,
    IMAGE_TYPES,
    MAX_PICKED_IMAGE_BYTES,
    MAX_SCRAPED_IMAGE_BYTES,
    type ImageExtension,
} from '../../shared/imageAsset'

let _imageDir: string | null = null

export function initImageStore(dir: string) {
    _imageDir = dir
    return dir
}

export function getImageDir() {
    if (!_imageDir) throw new Error('image store not initialized — call initImageStore(dir) first')
    return _imageDir
}

/**
 * `<ownerId>-<nonce>.<ext>`. The nonce is what makes a replaced image show up:
 * the renderer points an <img> at the file name, so reusing it would leave the
 * browser serving the image it already cached under that URL.
 */
const FILE_NAME = /^[0-9a-fA-F-]{36}-[0-9a-f]{8}\.[a-z]+$/

function fileNameFor(ownerId: string, ext: ImageExtension) {
    return `${ownerId}-${randomBytes(4).toString('hex')}.${ext}`
}

/** `bytes` as a data URL the renderer can show without a file. */
export function imageDataUrl(bytes: Uint8Array, ext: ImageExtension) {
    return `data:${IMAGE_TYPES[ext].mime};base64,${Buffer.from(bytes).toString('base64')}`
}

// The prolog and each comment stop at their first terminator. Letting one run on past it gives
// a file of comments exponentially many readings, and a scraped icon could freeze main with that.
const SVG_START =
    /^(?:<\?xml(?:(?!\?>)[\s\S])*\?>\s*)?(?:<!--(?:(?!-->)[\s\S])*-->\s*)*(?:<!DOCTYPE svg|<svg[\s>])/i

/**
 * Which image type `bytes` actually is, or null if it is not one we accept.
 * Sniffed rather than taken from the source's extension or Content-Type: for a
 * scraped icon both of those are written by whoever we just fetched from.
 */
export function sniffImageExtension(bytes: Uint8Array): ImageExtension | null {
    for (const [ext, type] of Object.entries(IMAGE_TYPES)) {
        if (!type.magic) continue
        if (type.magic.every((byte, i) => bytes[i] === byte)) {
            // 'RIFF' also starts .wav and .avi; only WEBP at offset 8 is ours.
            if (ext === 'webp') {
                const tag = new TextDecoder().decode(bytes.subarray(8, 12))
                if (tag !== 'WEBP') continue
            }
            return ext as ImageExtension
        }
    }
    // SVG has no magic number. Look for an <svg or an XML prolog in the head of
    // the file, where a real SVG has one and a mislabelled binary does not.
    const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 512)).trim()
    return SVG_START.test(head) ? 'svg' : null
}

/**
 * Why a write was refused. Carried rather than collapsed to null because the
 * two paths need it differently: a scrape only cares that it failed, but a user
 * who picked a file is owed the actual reason — "that is not an image" is a
 * lie when the truth is "that photo is 4MB".
 */
export type ImageWriteResult =
    | { ok: true; fileName: string }
    | { ok: false; reason: 'empty' }
    | { ok: false; reason: 'too-large'; size: number; limit: number }
    | { ok: false; reason: 'unsupported' }

/**
 * Validates and writes `bytes` as a new file for the owner. Older files stay:
 * the caller removes the one its row named once the row points at the new one,
 * so a lookup that loses a race never deletes the file the winner wrote.
 * `limit` defaults to the scrape cap; a user-picked file passes the larger one.
 */
export async function writeImage(
    ownerId: string,
    bytes: Uint8Array,
    limit: number = MAX_SCRAPED_IMAGE_BYTES,
): Promise<ImageWriteResult> {
    const checked = checkImage(bytes, limit)
    if (!checked.ok) return checked

    const dir = getImageDir()
    await mkdir(dir, { recursive: true })
    const fileName = fileNameFor(ownerId, checked.ext)
    await writeFile(path.join(dir, fileName), bytes)
    return { ok: true, fileName }
}

/** writeImage's checks without the write, for bytes held before they are saved. */
export function checkImage(
    bytes: Uint8Array,
    limit: number,
): { ok: true; ext: ImageExtension } | Exclude<ImageWriteResult, { ok: true }> {
    if (bytes.byteLength === 0) return { ok: false, reason: 'empty' }
    if (bytes.byteLength > limit) {
        return { ok: false, reason: 'too-large', size: bytes.byteLength, limit }
    }
    const ext = sniffImageExtension(bytes)
    return ext ? { ok: true, ext } : { ok: false, reason: 'unsupported' }
}

/** Copies a file the user picked, against the more generous of the two caps. */
export async function importImageFile(ownerId: string, sourcePath: string) {
    const bytes = await readFile(sourcePath)
    return writeImage(ownerId, bytes, MAX_PICKED_IMAGE_BYTES)
}

const megabytes = (bytes: number) =>
    formatNumber(bytes / 1024 / 1024, { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** Says which of the three ways a picked file was refused actually happened.
 *  One message for all of them read as "wrong format" even when the file was a
 *  perfectly good JPEG that was simply large. A Message, not an AppError, so this
 *  module stays free of the handlers. */
export function pickFailureMessage(
    failure: Exclude<ImageWriteResult, { ok: true }>,
    kind: 'logo' | 'photo',
): Message {
    switch (failure.reason) {
        case 'empty':
            return { key: 'errors.images.imageStore.empty' }
        case 'too-large':
            return {
                key: `errors.images.imageStore.tooLarge.${kind}`,
                params: { size: megabytes(failure.size), limit: megabytes(failure.limit) },
            }
        case 'unsupported':
            return {
                key: `errors.images.imageStore.unsupported.${kind}`,
                // File extensions, not words, so a plain comma list
                params: { formats: IMAGE_PICK_EXTENSIONS.join(', ') },
            }
    }
}

/** Reads a cached image for the asset protocol. Null covers both "no such file"
 *  and "that is not a name this store hands out" — see FILE_NAME. */
export async function readImage(fileName: string): Promise<Buffer | null> {
    if (!FILE_NAME.test(fileName) || path.basename(fileName) !== fileName) return null
    try {
        return await readFile(path.join(getImageDir(), fileName))
    } catch {
        return null
    }
}

async function listImageFiles() {
    try {
        return await readdir(getImageDir())
    } catch {
        return [] // no directory yet — nothing has ever been cached
    }
}

/** Removes one cached file. A name this store didn't hand out is ignored, so a
 *  row edited in db:studio can't aim this at anything else. */
export async function deleteImageFile(fileName: string | null) {
    if (!fileName || !FILE_NAME.test(fileName) || path.basename(fileName) !== fileName) return
    await unlink(path.join(getImageDir(), fileName)).catch(() => {})
}

/**
 * Drops cached files no row points at. Deletes are soft, so a deleted owner's
 * file is deliberately left alone until the row is really gone; this runs at
 * startup and also catches rows removed outside the app, in db:studio.
 */
export async function sweepOrphanImages(liveFileNames: Iterable<string>) {
    const live = new Set(liveFileNames)
    const dir = getImageDir()
    let removed = 0
    for (const name of await listImageFiles()) {
        if (live.has(name)) continue
        await unlink(path.join(dir, name)).catch(() => {})
        removed++
    }
    return removed
}
