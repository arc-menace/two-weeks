// This install's id, for Cloud sync to name the device behind each change (sc-336). Never sent
// anywhere yet. Takes its file from main.ts, like the image store, so it stays free of electron.
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { writeAtomic } from './atomicWrite'

type DeviceFile = { id: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** How many characters Settings > About shows: enough to tell a handful of laptops apart. */
export const DEVICE_ID_PREFIX_LENGTH = 8

let _deviceId: string | null = null

/** The file's id, `'missing'` on a first launch, or `'damaged'` when it is there but names no device. */
function readId(file: string): DeviceFile | 'missing' | 'damaged' {
    let text: string
    try {
        text = readFileSync(file, 'utf8')
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') return 'missing'
        // Any other read error could hide a real id, and overwriting it would split the device in two.
        throw err
    }
    try {
        const { id } = JSON.parse(text) as Partial<DeviceFile>
        if (typeof id === 'string' && UUID.test(id)) return { id }
    } catch {
        // A damaged file can't name a device.
    }
    return 'damaged'
}

/** Atomic, so a crash mid-write can't leave a half-written id that reads as damaged. */
async function writeId(file: string, id: string) {
    await writeAtomic(file, JSON.stringify({ id } satisfies DeviceFile) + '\n', {
        makeFolder: true,
    })
}

/** The id in `file`; a damaged file takes back `recover`'s id so the install stays one device. */
export async function readOrCreateDeviceId(
    file: string,
    recover: () => Promise<string | null> = () => Promise.resolve(null),
): Promise<string> {
    const existing = readId(file)
    if (typeof existing === 'object') return existing.id
    if (existing === 'damaged') {
        const recovered = await recover()
        // A new id would split the install's history into two devices, the harm the read-error throw guards against.
        if (recovered && UUID.test(recovered)) {
            console.warn(
                '[device] no valid id in the file; restoring it from the newest stamp:',
                file,
            )
            await writeId(file, recovered)
            return recovered
        }
        console.warn('[device] no valid id in the file or a stamp; writing a new one:', file)
    }
    const id = randomUUID()
    await writeId(file, id)
    return id
}

export function initDeviceId(id: string) {
    _deviceId = id
}

export function getDeviceId() {
    if (!_deviceId) throw new Error('device id not initialized — call initDeviceId(id) first')
    return _deviceId
}

/** Only the prefix crosses to the renderer; nothing there needs the whole id yet. */
export function GetDeviceIdPrefix(): Promise<string> {
    return Promise.resolve(getDeviceId().slice(0, DEVICE_ID_PREFIX_LENGTH))
}
