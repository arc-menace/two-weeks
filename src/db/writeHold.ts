// Holds the app's writes while a restore backs up what it is about to replace (sc-141; docs/data.md, Backups).
import { AsyncResource } from 'node:async_hooks'

type Waiting = { start: () => void; refuse: (reason: Error) => void }

let waiting: Waiting[] | null = null
let refusal: Error | null = null
const fileWrites = new Set<Promise<unknown>>()

/** Runs `write` now, or once a hold is released; rejects when the hold ends in a refusal instead. */
export function whenWritable<T>(write: () => Promise<T>): Promise<T> {
    if (refusal) return Promise.reject(refusal)
    if (!waiting) return write()
    const held = waiting
    return new Promise<T>((resolve, reject) => {
        // Bound, or it would run in the async context of whoever releases it.
        held.push({ start: AsyncResource.bind(() => resolve(write())), refuse: reject })
    })
}

/** For a file with no database row, such as a transcript, whose write a backup has to wait for itself. */
export function writeFileWhenWritable<T>(write: () => Promise<T>): Promise<T> {
    return whenWritable(() => {
        const done = write()
        fileWrites.add(done)
        const forget = () => void fileWrites.delete(done)
        done.then(forget, forget)
        return done
    })
}

export async function fileWritesSettled() {
    await Promise.allSettled([...fileWrites])
}

/** Makes every later write wait. Ones already started, or on the write queue, still finish. */
export function holdWrites() {
    waiting ??= []
}

/** Starts the held writes, in their order, before it returns. */
export function releaseWrites() {
    const held = waiting ?? []
    waiting = null
    for (const { start } of held) start()
}

/** Fails the held writes and every later one, until a database is opened again. */
export function refuseWrites(reason: Error) {
    const held = waiting ?? []
    waiting = null
    refusal = reason
    for (const { refuse } of held) refuse(reason)
}

export function resetWriteHold() {
    releaseWrites()
    refusal = null
}
