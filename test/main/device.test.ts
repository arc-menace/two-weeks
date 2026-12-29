// The install's device id: written once to device.json, read back unchanged, recovered from the newest stamp when damaged.
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GetDeviceIdPrefix, initDeviceId, readOrCreateDeviceId } from '../../src/main/device'

// Stricter than device.ts on purpose: what it writes is v4, what it accepts is any uuid.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

const STAMPED = '0f1e2d3c-4b5a-4697-8877-665544332211'

let dir: string
let file: string

beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'two-weeks-device-'))
    file = path.join(dir, 'profile', 'device.json')
})

afterEach(async () => {
    vi.restoreAllMocks()
    await rm(dir, { recursive: true, force: true })
})

const stored = async () => JSON.parse(await readFile(file, 'utf8')) as { id: string }

async function damage(text: string) {
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, text)
}

const DAMAGED = [
    ['not json', '{ id: '],
    ['no id', '{}'],
    ['an id that is not a uuid', '{ "id": "laptop" }'],
]

describe('readOrCreateDeviceId', () => {
    it('writes a random v4 uuid when there is no file, making the folder too', async () => {
        const id = await readOrCreateDeviceId(file)
        expect(id).toMatch(UUID)
        expect(await stored()).toEqual({ id })
    })

    it('returns the stored id on later launches and leaves the file alone', async () => {
        const first = await readOrCreateDeviceId(file)
        const before = await readFile(file, 'utf8')
        expect(await readOrCreateDeviceId(file)).toBe(first)
        expect(await readFile(file, 'utf8')).toBe(before)
    })

    it('gives each profile folder its own id', async () => {
        const other = path.join(dir, 'other', 'device.json')
        expect(await readOrCreateDeviceId(file)).not.toBe(await readOrCreateDeviceId(other))
    })

    it('mints rather than recovers when the file is missing, so a copied database brings no id', async () => {
        const recover = vi.fn(() => Promise.resolve(STAMPED))
        expect(await readOrCreateDeviceId(file, recover)).not.toBe(STAMPED)
        expect(recover).not.toHaveBeenCalled()
    })

    it('does not look for a stamp when the file holds an id', async () => {
        await damage(JSON.stringify({ id: STAMPED }))
        const recover = vi.fn(() => Promise.resolve(null))
        expect(await readOrCreateDeviceId(file, recover)).toBe(STAMPED)
        expect(recover).not.toHaveBeenCalled()
    })

    it.each(DAMAGED)(
        'takes back the stamped id for a file holding %s, with a warning',
        async (_label, text) => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
            await damage(text)
            expect(await readOrCreateDeviceId(file, () => Promise.resolve(STAMPED))).toBe(STAMPED)
            expect(await stored()).toEqual({ id: STAMPED })
            expect(warn).toHaveBeenCalledWith(
                '[device] no valid id in the file; restoring it from the newest stamp:',
                file,
            )
        },
    )

    it.each([
        ['no stamp', null],
        ['a stamp whose device is not a uuid', 'seed-laptop'],
    ])(
        'replaces a damaged file when the database has %s, with a warning',
        async (_label, recovered) => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
            await damage('{ id: ')
            const id = await readOrCreateDeviceId(file, () => Promise.resolve(recovered))
            expect(id).toMatch(UUID)
            expect(await stored()).toEqual({ id })
            expect(warn).toHaveBeenCalledWith(
                '[device] no valid id in the file or a stamp; writing a new one:',
                file,
            )
        },
    )

    it('throws rather than overwrite a file it cannot read', async () => {
        // A directory where the file should be: readable as neither missing nor damaged.
        await mkdir(file, { recursive: true })
        await expect(readOrCreateDeviceId(file)).rejects.toThrow()
    })
})

describe('the device id accessor', () => {
    it('throws before main.ts initializes it', async () => {
        vi.resetModules()
        const fresh = await import('../../src/main/device')
        expect(() => fresh.getDeviceId()).toThrow('device id not initialized')
    })

    it('hands the renderer only the prefix', async () => {
        initDeviceId(STAMPED)
        expect(await GetDeviceIdPrefix()).toBe('0f1e2d3c')
    })
})
