// Replacing a file through a temp file renamed over it, so a crash or failed write leaves the old one whole.
import { randomBytes } from 'node:crypto'
import { mkdir, rename, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'

/** How long an operation waits out a brief lock before failing. */
const LOCK_RETRY_MS = 1000
const BRIEF_LOCKS = new Set(['EPERM', 'EACCES', 'EBUSY'])

/** Retries `run`, since Windows refuses a file a scanner, the indexer or a history commit briefly holds open (sc-523). */
export async function retryLocked<T>(run: () => Promise<T>): Promise<T> {
    const deadline = Date.now() + LOCK_RETRY_MS
    for (let wait = 10; ; wait = Math.min(wait * 2, 100)) {
        try {
            return await run()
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

export const renameOver = (from: string, to: string) => retryLocked(() => rename(from, to))

/** Whether `name` is a temp file of `writeAtomic`'s, rather than a user's file that starts with a dot. */
export const isAtomicTemp = (name: string) => /^\..+\.[0-9a-f]{8}\.tmp$/.test(name)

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
