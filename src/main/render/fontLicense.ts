/**
 * Whether a font file's own license lets anyone share it (sc-417), from its
 * `name` table (IDs 13 and 14). Template export leaves the rest out by default,
 * since fonts copied from this computer (Calibri, Arial) may only be used on it.
 * A font with no license text counts as licensed: no claim it may be shared.
 */

/** Licenses that allow handing the file to anyone. */
const OPEN_LICENSE =
    /open font licen[cs]e|scripts\.sil\.org\/ofl|openfontlicense\.org|apache licen[cs]e|apache\.org\/licenses|ubuntu font licen[cs]e|bitstream vera|gust font licen[cs]e|gnu general public licen[cs]e|public domain|creativecommons\.org\/publicdomain|\bcc0\b/i

export type FontLicense = { family: string | null; open: boolean }

/** Name IDs: 1 family, 13 license, 14 license URL, 16 typographic family. */
const WANTED = new Set([1, 13, 14, 16])

/** Reads the first font's name table; null when the file isn't one typst could read either. */
function nameRecords(bytes: Buffer): Map<number, string> | null {
    // A collection (.ttc) starts with a table of offsets; its first font speaks for it.
    const start = bytes.toString('latin1', 0, 4) === 'ttcf' ? bytes.readUInt32BE(12) : 0
    const tables = bytes.readUInt16BE(start + 4)
    let name: number | null = null
    for (let i = 0; i < tables; i++) {
        const entry = start + 12 + i * 16
        if (bytes.toString('latin1', entry, entry + 4) === 'name')
            name = bytes.readUInt32BE(entry + 8)
    }
    if (name === null) return null
    const count = bytes.readUInt16BE(name + 2)
    const strings = name + bytes.readUInt16BE(name + 4)
    const found = new Map<number, { text: string; rank: number }>()
    for (let i = 0; i < count; i++) {
        const record = name + 6 + i * 12
        const platform = bytes.readUInt16BE(record)
        const language = bytes.readUInt16BE(record + 4)
        const id = bytes.readUInt16BE(record + 6)
        if (!WANTED.has(id)) continue
        const length = bytes.readUInt16BE(record + 8)
        const at = strings + bytes.readUInt16BE(record + 10)
        const raw = Buffer.from(bytes.subarray(at, at + length))
        // An odd-length UTF-16 record is broken; skip it rather than lose the other names.
        if (platform !== 1 && raw.length % 2) continue
        // Mac Roman is one byte a character; Unicode and Windows are UTF-16BE.
        const text = platform === 1 ? raw.toString('latin1') : raw.swap16().toString('utf16le')
        // Windows US English is the font's main name, then any Windows name, then Mac.
        const rank = platform === 3 ? (language === 0x409 ? 2 : 1) : 0
        if (rank > (found.get(id)?.rank ?? -1)) found.set(id, { text, rank })
    }
    return new Map([...found].map(([id, { text }]) => [id, text]))
}

export function fontLicense(bytes: Buffer): FontLicense {
    let names: Map<number, string> | null
    try {
        names = nameRecords(bytes)
    } catch {
        // Read past the end: a broken file claims nothing.
        names = null
    }
    if (!names) return { family: null, open: false }
    const license = `${names.get(13) ?? ''} ${names.get(14) ?? ''}`
    return { family: names.get(16) ?? names.get(1) ?? null, open: OPEN_LICENSE.test(license) }
}
