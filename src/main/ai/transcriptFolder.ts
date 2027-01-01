// A folder of JSON transcripts, one file per id, for the interview and the chats.
// Files, not the database: they are bulky text the app only reads whole.
import { readdir, readFile, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { nowIso } from '../../db/clock'
import { writeFileWhenWritable } from '../../db/writeHold'
import { writeAtomic } from '../atomicWrite'

const DAY_MS = 24 * 60 * 60 * 1000

function nullIfMissing(err: NodeJS.ErrnoException): null {
    if (err.code === 'ENOENT') return null
    throw err
}

export class TranscriptFolder<T extends { updatedAt: string }> {
    private folder: string | null = null
    // Writes to one file run in order, so an older snapshot never lands last.
    private queues = new Map<string, Promise<void>>()

    /** `parse` turns a file's JSON into a transcript, or null for one it can't use. */
    constructor(
        private name: string,
        private isId: (id: string) => boolean,
        private parse: (raw: unknown) => T | null,
    ) {}

    init(dir: string) {
        this.folder = dir
    }

    private dir() {
        if (!this.folder) throw new Error(`The ${this.name} folder has not been set`)
        return this.folder
    }

    private fileOf(id: string) {
        return path.join(this.dir(), `${id}.json`)
    }

    private queued(id: string, change: () => Promise<void>) {
        const run = () => writeFileWhenWritable(change)
        const next = (this.queues.get(id) ?? Promise.resolve()).then(run, run)
        this.queues.set(id, next)
        void next
            .finally(() => this.queues.get(id) === next && this.queues.delete(id))
            .catch(() => {})
        return next
    }

    /** Resolves once every write and delete queued so far has finished. */
    async settled() {
        await Promise.allSettled([...this.queues.values()])
    }

    write(id: string, transcript: T) {
        const snapshot = JSON.stringify({ ...transcript, updatedAt: nowIso() })
        return this.queued(id, () => writeAtomic(this.fileOf(id), snapshot, { makeFolder: true }))
    }

    async read(id: string): Promise<T | null> {
        return this.load(id).catch(() => null)
    }

    /** As `read`, but throws when the file is there and the disk won't give it, e.g. locked by another program. */
    private async load(id: string): Promise<T | null> {
        if (!this.isId(id)) return null
        await this.queues.get(id)
        const text = await readFile(this.fileOf(id), 'utf8').catch(nullIfMissing)
        if (text === null) return null
        try {
            return this.parse(JSON.parse(text))
        } catch {
            return null
        }
    }

    private async ids() {
        // A file whose first write is still queued isn't in the folder yet.
        await this.settled()
        const names = (await readdir(this.dir()).catch(nullIfMissing)) ?? []
        return names.filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -'.json'.length))
    }

    /** Every readable transcript; unreadable files are skipped, not deleted. */
    async all(): Promise<T[]> {
        return (await this.scan()).found
    }

    /** `all`, and whether the disk gave every file: what it refused may be there on the next read. */
    async scan(): Promise<{ found: T[]; complete: boolean }> {
        const ids = await this.ids().catch(() => null)
        if (!ids) return { found: [], complete: false }
        const loads = await Promise.allSettled(ids.map((id) => this.load(id)))
        return {
            found: loads.flatMap((l) => (l.status === 'fulfilled' && l.value ? [l.value] : [])),
            complete: loads.every((l) => l.status === 'fulfilled'),
        }
    }

    delete(id: string) {
        if (!this.isId(id)) return Promise.resolve()
        return this.queued(id, () => rm(this.fileOf(id), { force: true }))
    }

    /** Deletes transcripts not written to in `days` days, except `keep`. Returns how many went. */
    async purge(days: number, keep: ReadonlySet<string> = new Set(), now = Date.now()) {
        const cutoff = now - days * DAY_MS
        let count = 0
        for (const id of await this.ids().catch(() => [])) {
            if (keep.has(id)) continue
            const transcript = await this.read(id)
            // Unreadable files go by their modified time instead.
            const updated = transcript
                ? Date.parse(transcript.updatedAt)
                : (await stat(this.fileOf(id)).catch(() => null))?.mtimeMs
            if (updated === undefined || Number.isNaN(updated) || updated >= cutoff) continue
            await this.queued(id, () => rm(this.fileOf(id), { force: true }))
            count++
        }
        return count
    }
}
