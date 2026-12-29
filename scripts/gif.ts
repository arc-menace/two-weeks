// A looping GIF89a from RGBA frames. Written here, like the ICO, so the committed output can't change with an
// encoder's version (docs/build.md, "Icons").
export type Rgb = [number, number, number]
type GifFrames = {
    width: number
    height: number
    /** RGBA, opaque, each width x height. */
    frames: Uint8Array[]
    /** Up to 256 colors. Every pixel takes the nearest one. */
    palette: Rgb[]
    /** Hundredths of a second per frame. */
    delay: number
}

const u16 = (n: number) => [n & 0xff, n >> 8]

/** GIF's LZW at 8 bits a pixel, cut into the format's 255-byte blocks. */
function compress(pixels: Uint8Array): Buffer {
    const CLEAR = 256
    const END = 257
    const out: number[] = []
    let bits = 0
    let bitCount = 0
    let width = 9
    let next = END + 1
    let codes = new Map<number, number>()
    const emit = (code: number) => {
        bits |= code << bitCount
        bitCount += width
        for (; bitCount >= 8; bitCount -= 8) {
            out.push(bits & 0xff)
            bits >>>= 8
        }
    }
    emit(CLEAR)
    let run = pixels[0]!
    for (const pixel of pixels.subarray(1)) {
        const key = run * 256 + pixel
        const known = codes.get(key)
        if (known !== undefined) {
            run = known
            continue
        }
        emit(run)
        run = pixel
        if (next === 4096) {
            emit(CLEAR)
            codes = new Map()
            width = 9
            next = END + 1
        } else {
            // The decoder is one code behind, so the width grows only once a code needs it
            if (next === 1 << width) width++
            codes.set(key, next++)
        }
    }
    emit(run)
    emit(END)
    if (bitCount > 0) out.push(bits & 0xff)

    const blocks = [Buffer.from([8])]
    for (let i = 0; i < out.length; i += 255) {
        const block = out.slice(i, i + 255)
        blocks.push(Buffer.from([block.length, ...block]))
    }
    return Buffer.concat([...blocks, Buffer.from([0])])
}

function nearestIn(palette: Rgb[]): (r: number, g: number, b: number) => number {
    const seen = new Map<number, number>()
    return (r, g, b) => {
        const key = (r << 16) | (g << 8) | b
        let best = seen.get(key)
        if (best === undefined) {
            const distances = palette.map(
                (color) => (color[0] - r) ** 2 + (color[1] - g) ** 2 + (color[2] - b) ** 2,
            )
            best = distances.indexOf(Math.min(...distances))
            seen.set(key, best)
        }
        return best
    }
}

export function encodeGif({ width, height, frames, palette, delay }: GifFrames): Buffer {
    if (palette.length > 256) throw new Error(`A GIF holds 256 colors, got ${palette.length}`)
    const table = Buffer.alloc(256 * 3)
    palette.forEach((color, i) => table.set(color, i * 3))
    const nearest = nearestIn(palette)
    const size = [...u16(width), ...u16(height)]
    return Buffer.concat([
        Buffer.from('GIF89a'),
        // 0xf7: a global table of 256 colors
        Buffer.from([...size, 0xf7, 0, 0]),
        table,
        // Loop forever
        Buffer.from([0x21, 0xff, 11]),
        Buffer.from('NETSCAPE2.0'),
        Buffer.from([3, 1, 0, 0, 0]),
        ...frames.flatMap((rgba) => {
            const pixels = new Uint8Array(width * height)
            for (let i = 0; i < pixels.length; i++) {
                pixels[i] = nearest(rgba[i * 4]!, rgba[i * 4 + 1]!, rgba[i * 4 + 2]!)
            }
            return [
                // 4: leave the frame up; the next one covers it
                Buffer.from([0x21, 0xf9, 4, 4, ...u16(delay), 0, 0]),
                Buffer.from([0x2c, 0, 0, 0, 0, ...size, 0]),
                compress(pixels),
            ]
        }),
        Buffer.from([0x3b]),
    ])
}
