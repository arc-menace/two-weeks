// The smallest font file fontLicense can read: one `name` table with a family and
// a license, so tests can make open and licensed fonts without real font files.
export const OFL = 'This Font Software is licensed under the SIL Open Font License, Version 1.1.'
export const EULA = 'You may use this font as permitted by the EULA for the product it came with.'

/** One `name` record; Windows US English unless told otherwise, `bytes` for a broken one. */
export type NameRecord = {
    id: number
    text?: string
    bytes?: Buffer
    platform?: number
    language?: number
}

export function fakeFont(family: string, license: string | null = OFL): Buffer {
    const names: NameRecord[] = [{ id: 1, text: family }]
    if (license !== null) names.push({ id: 13, text: license })
    return fakeNameTable(names)
}

export function fakeNameTable(names: NameRecord[]): Buffer {
    const strings = names.map((n) => n.bytes ?? Buffer.from(n.text ?? '', 'utf16le').swap16())
    const header = 6 + names.length * 12
    const table = Buffer.alloc(header + strings.reduce((n, s) => n + s.length, 0))
    table.writeUInt16BE(names.length, 2)
    table.writeUInt16BE(header, 4)
    let offset = 0
    names.forEach((n, i) => {
        const record = 6 + i * 12
        table.writeUInt16BE(n.platform ?? 3, record) // Windows
        table.writeUInt16BE(1, record + 2) // Unicode BMP
        table.writeUInt16BE(n.language ?? 0x409, record + 4)
        table.writeUInt16BE(n.id, record + 6)
        table.writeUInt16BE(strings[i]!.length, record + 8)
        table.writeUInt16BE(offset, record + 10)
        strings[i]!.copy(table, header + offset)
        offset += strings[i]!.length
    })
    const directory = Buffer.alloc(12 + 16)
    directory.writeUInt32BE(0x00010000, 0)
    directory.writeUInt16BE(1, 4)
    directory.write('name', 12, 'latin1')
    directory.writeUInt32BE(28, 20)
    directory.writeUInt32BE(table.length, 24)
    return Buffer.concat([directory, table])
}
