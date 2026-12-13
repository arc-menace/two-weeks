// Replacing a file through a temp file renamed over it, so a crash or failed write leaves the old one whole.
import { randomBytes } from 'node:crypto'
import { mkdir, rename, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'

/** How long a rename over a file waits out a brief lock before failing. */
const RENAME_RETRY_MS = 1000
const BRIEF_LOCKS = new Set(['EPERM', 'EACCES', 'EBUSY'])

/** Retries, since Windows refuses to replace a file a scanner, the indexer or a history commit briefly holds open (sc-523). */
export async function renameOver(from: string, to: string) {
    const deadline = Date.now() + RENAME_RETRY_MS
    for (let wait = 10; ; wait = Math.min(wait * 2, 100)) {
        try {
            return await rename(from, to)
        } catch (err) {
            const code = (err as NodeJS.ErrnoException).code ?? ''
            if (
                process.platform !== 'win32' ||
                !BRIEF_LOCKS.has(code) ||
                Date.now() + wait > deadline
            )
                throw err
            await new Promise((resolve) => setTimeout(resolve, wait))
        }
    }
}

/**
 * Writes `content` to `file` through a hidden temp file beside it, which folder
 * walks skip by its leading dot. A missing folder fails unless `makeFolder`,
 * since a document's save decides itself what a gone folder means.
 */
export async function writeAtomic(
    file: string,
    content: string | Uint8Array,
    { makeFolder = false } = {},
) {
    if (makeFolder) await mkdir(path.dirname(file), { recursive: true })
    const temp = path.join(
        path.dirname(file),
        `.${path.basename(file)}.${randomBytes(4).toString('hex')}.tmp`,
    )
    try {
        await writeFile(temp, content, { flag: 'wx' })
        await renameOver(temp, file)
    } catch (err) {
        await unlink(temp).catch(() => undefined)
        throw err
    }
}
