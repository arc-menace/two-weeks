// Builds the app and site icons and the mac DMG background from the SVG logos in src/assets/logo/. Run with
// `npm run generate-icons` after changing a logo, and commit the output.
// Every PNG is rendered from the SVG at its own size, never downscaled from a bigger one.
// The output must be byte-for-byte reproducible: resvg is pinned and loads no fonts,
// and the ICO is packed here because ImageMagick stamps dates into it.
// The Icon Composer file (macOS 26) is made by hand and never touched.
import { Resvg } from '@resvg/resvg-js'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DMG_ICON_SIZE, DMG_ICONS, DMG_WINDOW } from './dmg-layout'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const LOGO_DIR = path.join(ROOT, 'src/assets/logo')
// Forge reads these through config/forge.config.ts. The site serves site/public/ from its root.
const DESKTOP_DIR = path.join(ROOT, 'assets/app-icon')
const DMG_DIR = path.join(ROOT, 'assets/dmg')
const WEB_DIR = path.join(ROOT, 'site/public')

const LOGO_LIGHT = 'logo-light.svg'
const LOGO_DARK = 'logo-dark.svg'
// The light-ink logo, which sits on the dark plate.
const ICON_LOGO = LOGO_DARK
// Optional simplified mark for SMALL_MAX px and under. Falls back to ICON_LOGO.
const SMALL_LOGO = 'logo-small-dark.svg'
const SMALL_MAX = 32

const PLATE_COLOR = '#0E1112'
// Share of a plated icon the logo's viewBox fills. At 80% this logo's farthest corner
// is 37% from the center, inside the maskable safe zone (a circle of radius 40%).
const PLATE_LOGO_SCALE = 0.8
// Windows ICO: corner radius and the share of the width the cropped logo fills.
const WIN_RADIUS = 0.2
const WIN_LOGO_SCALE = 0.6

const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256]
const FAVICON_SIZES = [16, 32, 48]
const ICNS_SIZES = [16, 32, 128, 256, 512]

const svgs = new Map<string, string>()
function logo(name: string): string {
    let svg = svgs.get(name)
    if (svg === undefined) {
        svg = readFileSync(path.join(LOGO_DIR, name), 'utf8')
        svgs.set(name, svg)
    }
    return svg
}

// The viewBox cut to a square around the artwork, so the mark fills the width.
function cropped(svg: string): string {
    const resvg = new Resvg(svg, { font: { loadSystemFonts: false } })
    const box = resvg.getBBox()
    const viewBox = /viewBox="([^"]*)"/
        .exec(svg)?.[1]
        ?.trim()
        .split(/[\s,]+/)
        .map(Number)
    if (!box || viewBox?.length !== 4) throw new Error('Logo needs a viewBox and visible content')
    const [vx, vy, vw] = viewBox as [number, number, number, number]
    const scale = vw / resvg.width
    const side = Math.max(box.width, box.height)
    const x = vx + (box.x - (side - box.width) / 2) * scale
    const y = vy + (box.y - (side - box.height) / 2) * scale
    return svg.replace(/viewBox="[^"]*"/, `viewBox="${x} ${y} ${side * scale} ${side * scale}"`)
}

// Small sizes use the small logo if there is one, else the icon logo cropped.
const hasSmallLogo = existsSync(path.join(LOGO_DIR, SMALL_LOGO))
function iconLogoAt(size: number): string {
    if (size > SMALL_MAX) return logo(ICON_LOGO)
    return hasSmallLogo ? logo(SMALL_LOGO) : cropped(logo(ICON_LOGO))
}

function render(svg: string, width: number, height = width): Buffer {
    const image = new Resvg(svg, {
        fitTo: { mode: 'width', value: width },
        font: { loadSystemFonts: false },
    }).render()
    if (image.width !== width || image.height !== height) {
        throw new Error(
            `Logo rendered at ${image.width}x${image.height}, expected ${width}x${height}`,
        )
    }
    return image.asPng()
}

function memo(make: (size: number) => Buffer): (size: number) => Buffer {
    const pngs = new Map<number, Buffer>()
    return (size) => {
        let png = pngs.get(size)
        if (!png) {
            png = make(size)
            pngs.set(size, png)
        }
        return png
    }
}

// The logo alone on transparent. Only favicon.ico uses it.
const icon = memo((size) => render(iconLogoAt(size), size))

// The logo on a dark plate, readable on any background. Offsets snap to whole pixels so
// edges don't blur at small sizes.
function onPlate(
    size: number,
    margin: number,
    radius: number,
    logoSvg = iconLogoAt(size),
    logoScale = PLATE_LOGO_SCALE,
): Buffer {
    const offset = Math.round(size * margin)
    const plate = size - 2 * offset
    const inset = offset + Math.round((plate * (1 - logoScale)) / 2)
    const inner = size - 2 * inset
    const href = `data:image/svg+xml;base64,${Buffer.from(logoSvg).toString('base64')}`
    return render(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">` +
            `<rect x="${offset}" y="${offset}" width="${plate}" height="${plate}" rx="${size * radius}" fill="${PLATE_COLOR}"/>` +
            `<image href="${href}" x="${inset}" y="${inset}" width="${inner}" height="${inner}"/>` +
            `</svg>`,
        size,
    )
}

// Link-preview image: the logo on the plate color. No wordmark, since resvg loads no fonts.
function ogImage(): Buffer {
    const [width, height, logoSize] = [1200, 630, 560]
    const href = `data:image/svg+xml;base64,${Buffer.from(logo(ICON_LOGO)).toString('base64')}`
    return render(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">` +
            `<rect width="${width}" height="${height}" fill="${PLATE_COLOR}"/>` +
            `<image href="${href}" x="${(width - logoSize) / 2}" y="${(height - logoSize) / 2}" width="${logoSize}" height="${logoSize}"/>` +
            `</svg>`,
        width,
        height,
    )
}

// The mac DMG window: app on the left, Applications on the right, an arrow between.
// Finder draws the icons and their labels on top. No text, since resvg loads no fonts.
function dmgBackground(scale: number): Buffer {
    const { width, height } = DMG_WINDOW
    const { y, appX, applicationsX } = DMG_ICONS
    // Arrow runs between the icons with a gap either side.
    const gap = DMG_ICON_SIZE / 2 + 24
    const [from, to] = [appX + gap, applicationsX - gap]
    // Dots fill the run up to the chevron, darkening toward it.
    const count = 5
    const step = (to - 44 - from) / (count - 1)
    const dots = Array.from({ length: count }, (_, i) => {
        const x = from + i * step
        return `<rect x="${x}" y="${y - 5}" width="10" height="10" rx="2" fill="#0E1112" opacity="${0.12 + i * 0.1}"/>`
    }).join('')
    // A chevron in the logo's teal, echoing its rotated square.
    const head = `<path d="M ${to - 22} ${y - 20} L ${to - 2} ${y} L ${to - 22} ${y + 20}" fill="none" stroke="#007B67" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`
    return render(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">` +
            `<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">` +
            `<stop offset="0" stop-color="#FBFCFC"/><stop offset="1" stop-color="#E9EEEE"/>` +
            `</linearGradient></defs>` +
            `<rect width="${width}" height="${height}" fill="url(#bg)"/>` +
            dots +
            head +
            `</svg>`,
        width * scale,
        height * scale,
    )
}

const plated = memo((size) => onPlate(size, 0, 0))
// Pre-26 macOS shows the .icns unmasked, so it carries Apple's grid itself: an 824px
// rounded rect on a 1024 canvas.
const macPlated = memo((size) => onPlate(size, 100 / 1024, 185.4 / 1024))
// Windows shows the ICO unmasked, so it brings its own rounded corners. The logo is cropped
// at every size so the side padding is the same share whether the taskbar picks 24px or 256px.
const winPlated = memo((size) =>
    onPlate(
        size,
        0,
        WIN_RADIUS,
        size > SMALL_MAX ? cropped(logo(ICON_LOGO)) : iconLogoAt(size),
        WIN_LOGO_SCALE,
    ),
)

// PNG-compressed entries, which every Windows since Vista reads at any size.
function packIco(sizes: number[], image: (size: number) => Buffer): Buffer {
    const header = Buffer.alloc(6 + 16 * sizes.length)
    header.writeUInt16LE(1, 2)
    header.writeUInt16LE(sizes.length, 4)
    let offset = header.length
    sizes.forEach((size, i) => {
        const entry = 6 + 16 * i
        const png = image(size)
        // 0 means 256
        header.writeUInt8(size % 256, entry)
        header.writeUInt8(size % 256, entry + 1)
        header.writeUInt16LE(1, entry + 4)
        header.writeUInt16LE(32, entry + 6)
        header.writeUInt32LE(png.length, entry + 8)
        header.writeUInt32LE(offset, entry + 12)
        offset += png.length
    })
    return Buffer.concat([header, ...sizes.map(image)])
}

// One file for both themes: the light logo, swapped for the dark one when the browser
// is dark. The dark copy's ids get a prefix so the two never collide.
function themedSvg(): string {
    const parse = (name: string) => {
        const match = /<svg\b([^>]*)>([\s\S]*)<\/svg>/.exec(logo(name))
        if (!match) throw new Error(`${name} has no <svg> root`)
        return { attrs: match[1]!, body: match[2]!.trim() }
    }
    const light = parse(LOGO_LIGHT)
    const dark = parse(LOGO_DARK)
    const viewBox = (attrs: string) => /viewBox="([^"]*)"/.exec(attrs)?.[1]
    if (viewBox(light.attrs) !== viewBox(dark.attrs)) {
        throw new Error(`${LOGO_LIGHT} and ${LOGO_DARK} need the same viewBox`)
    }
    const darkBody = dark.body
        .replace(/\bid="([^"]+)"/g, 'id="dark-$1"')
        .replace(/url\(#([^)]+)\)/g, 'url(#dark-$1)')
        .replace(/href="#([^"]+)"/g, 'href="#dark-$1"')
    return [
        `<svg${light.attrs}>`,
        '  <style>.dark { display: none } @media (prefers-color-scheme: dark) { .light { display: none } .dark { display: inline } }</style>',
        `  <g class="light">${light.body}</g>`,
        `  <g class="dark">${darkBody}</g>`,
        '</svg>',
        '',
    ].join('\n')
}

const manifest = {
    name: 'two weeks',
    short_name: 'two weeks',
    icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        // Same image: the logo already sits inside the maskable safe zone.
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    theme_color: PLATE_COLOR,
    background_color: PLATE_COLOR,
}

function write(file: string, data: string | Buffer) {
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, data)
    console.log(`wrote ${path.relative(ROOT, file)}`)
}

// iconutil only exists on macOS. Elsewhere the committed icon.icns stays as it is.
function writeIcns(file: string) {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'two-weeks-icons-'))
    try {
        const iconset = path.join(tmp, 'icon.iconset')
        mkdirSync(iconset)
        for (const size of ICNS_SIZES) {
            writeFileSync(path.join(iconset, `icon_${size}x${size}.png`), macPlated(size))
            writeFileSync(path.join(iconset, `icon_${size}x${size}@2x.png`), macPlated(size * 2))
        }
        const result = spawnSync('iconutil', ['-c', 'icns', '-o', file, iconset], {
            encoding: 'utf8',
        })
        if ((result.error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT') {
            console.warn(
                `skipped ${path.relative(ROOT, file)}: iconutil not found (it ships with macOS)`,
            )
            return
        }
        if (result.error || result.status !== 0) {
            throw new Error(`iconutil failed: ${result.error?.message ?? result.stderr}`)
        }
        console.log(`wrote ${path.relative(ROOT, file)}`)
    } finally {
        rmSync(tmp, { recursive: true, force: true })
    }
}

if (!hasSmallLogo) console.log(`no ${SMALL_LOGO}, using ${ICON_LOGO} at every size`)

write(path.join(DESKTOP_DIR, 'icon.ico'), packIco(ICO_SIZES, winPlated))
write(path.join(DESKTOP_DIR, 'icon.png'), plated(512))
writeIcns(path.join(DESKTOP_DIR, 'icon.icns'))
// appdmg picks up the @2x file next to the 1x one for Retina screens.
write(path.join(DMG_DIR, 'background.png'), dmgBackground(1))
write(path.join(DMG_DIR, 'background@2x.png'), dmgBackground(2))

write(path.join(WEB_DIR, 'favicon.ico'), packIco(FAVICON_SIZES, icon))
write(path.join(WEB_DIR, 'icon.svg'), themedSvg())
write(path.join(WEB_DIR, 'apple-touch-icon.png'), plated(180))
write(path.join(WEB_DIR, 'icon-192.png'), plated(192))
write(path.join(WEB_DIR, 'icon-512.png'), plated(512))
write(path.join(WEB_DIR, 'og.png'), ogImage())
write(path.join(WEB_DIR, 'manifest.webmanifest'), `${JSON.stringify(manifest, null, 4)}\n`)
