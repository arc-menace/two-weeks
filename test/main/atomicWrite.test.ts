// The shared atomic write: a failed write leaves the old file whole and no temp file, and on
// Windows a rename refused by a brief lock is retried for a while (sc-523, sc-713).
import { mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('node:fs/promises', async (importOriginal) => {
    const real = await importOriginal<typeof import('node:fs/promises')>()
    return { ...real, rename: vi.fn(real.rename) }
})

import { writeAtomic } from '../../src/main/atomicWrite'

let dir: string
let file: string
const platform = process.platform

const failure = (code: string) => Object.assign(new Error(code), { code })
const onPlatform = (value: NodeJS.Platform) => Object.defineProperty(process, 'platform', { value })

/** Moves the faked clock along until `work` settles, letting real disk I/O finish in between. */
async function withClock<T>(work: Promise<T>) {
    let done = false
    work.then(
        () => (done = true),
        () => (done = true),
    )
    while (!done) {
        await vi.advanceTimersByTimeAsync(10)
        await new Promise((resolve) => setImmediate(resolve))
    }
    return work
}

beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'two-weeks-atomic-'))
    file = path.join(dir, 'data.json')
    await writeFile(file, 'old')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
})

afterEach(async () => {
    vi.useRealTimers()
    onPlatform(platform)
    vi.mocked(rename).mockReset()
    await rm(dir, { recursive: true, force: true })
})

describe('writeAtomic', () => {
    it('replaces the file, leaving nothing beside it', async () => {
        await writeAtomic(file, 'new')
        expect(await readFile(file, 'utf8')).toBe('new')
        expect(await readdir(dir)).toEqual(['data.json'])
    })

    it('fails on a missing folder unless asked to make it', async () => {
        const nested = path.join(dir, 'a', 'b', 'data.json')
        await expect(writeAtomic(nested, 'new')).rejects.toThrow()
        await writeAtomic(nested, 'new', { makeFolder: true })
        expect(await readFile(nested, 'utf8')).toBe('new')
    })

    it('leaves the old file whole and removes the temp file when the rename fails', async () => {
        vi.mocked(rename).mockRejectedValueOnce(failure('EIO'))
        await expect(writeAtomic(file, 'new')).rejects.toThrow('EIO')
        expect(await readFile(file, 'utf8')).toBe('old')
        expect(await readdir(dir)).toEqual(['data.json'])
    })

    it('waits out a brief lock on the file on Windows', async () => {
        onPlatform('win32')
        vi.mocked(rename)
            .mockRejectedValueOnce(failure('EPERM'))
            .mockRejectedValueOnce(failure('EACCES'))
            .mockRejectedValueOnce(failure('EBUSY'))
        await withClock(writeAtomic(file, 'new'))
        expect(await readFile(file, 'utf8')).toBe('new')
        expect(await readdir(dir)).toEqual(['data.json'])
    })

    it('gives up on a lock that outlasts a second on Windows, leaving the old file whole', async () => {
        onPlatform('win32')
        vi.mocked(rename).mockRejectedValue(failure('EPERM'))
        const started = Date.now()
        await expect(withClock(writeAtomic(file, 'new'))).rejects.toThrow('EPERM')
        // The faked clock also runs while the disk works, so only the floor is exact.
        expect(Date.now() - started).toBeGreaterThanOrEqual(900)
        expect(vi.mocked(rename).mock.calls.length).toBeGreaterThan(3)
        expect(await readFile(file, 'utf8')).toBe('old')
        expect(await readdir(dir)).toEqual(['data.json'])
    })

    it('fails at once on a lock elsewhere, where it is no brief hold', async () => {
        onPlatform('linux')
        vi.mocked(rename).mockRejectedValueOnce(failure('EPERM'))
        await expect(writeAtomic(file, 'new')).rejects.toThrow('EPERM')
        expect(rename).toHaveBeenCalledTimes(1)
        expect(await readFile(file, 'utf8')).toBe('old')
    })
})
