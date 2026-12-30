// Builds the app and site icons, the mac DMG background and the Windows install splash from the SVG logos in
// src/assets/logo/, and the browser extension's PNGs from its own icon.svg. Run `npm run generate-icons` after changing a logo, SPLASH_LOADER or the dark theme's page,
// line, ink or brand-500 color, and commit the output.
// Every PNG is rendered from the SVG at its own size, never downscaled from a bigger one.
// The output must be byte-for-byte reproducible: resvg is pinned and loads no installed fonts,
// and the ICO is packed here because ImageMagick stamps dates into it.
// The Icon Composer file (macOS 26) is made by hand and never touched; the beta and dev ones are it plus a tag.
import { Resvg } from '@resvg/resvg-js'
import { spawnSync } from 'node:child_process'
import {
    cpSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { SPLASH_LOADER } from '../src/components/layout/logoPulse'
import { appIconName, type BuildChannel } from '../src/shared/buildChannel'
import { LIGHT_COLORS, THEME_COLORS } from '../src/shared/themeColors'
import { DMG_ICON_SIZE, DMG_ICONS, DMG_WINDOW } from './dmg-layout'
import { encodeGif, type Rgb } from './gif'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const LOGO_DIR = path.join(ROOT, 'src/assets/logo')
// Forge reads these through config/forge.config.ts. The site serves site/public/ from its root.
const DESKTOP_DIR = path.join(ROOT, 'assets/app-icon')
const DMG_DIR = path.join(ROOT, 'assets/dmg')
const SQUIRREL_DIR = path.join(ROOT, 'assets/squirrel')
const WEB_DIR = path.join(ROOT, 'site/public')
// Chrome and Safari take no SVG icon in a manifest.
const EXTENSION_DIR = path.join(ROOT, 'extension/web/icons')

const LOGO_LIGHT = 'logo-light.svg'
const LOGO_DARK = 'logo-dark.svg'
// "two weeks" outlined in AppLogo's type (Figtree 800, -0.01em): its package ships only woff2, which resvg can't read.
const WORDMARK = 'wordmark-dark.svg'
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

// The band across the foot of a beta or dev icon, below the logo, and its word's cap height, both as
// shares of the plate. SMALL_MAX and under get the band alone: the word would be a smudge.
const TAG_BAND = 0.25
const TAG_CAP_HEIGHT = 0.125
const TAG_FONT = path.join(ROOT, 'typst-templates/fonts/SourceSans3-Bold.ttf')
type Tag = { word: string; fill: string; on: string }
const TAGS: Record<Exclude<BuildChannel, 'stable'>, Tag> = {
    beta: { word: 'BETA', fill: LIGHT_COLORS.beta, on: LIGHT_COLORS['beta-on'] },
    dev: { word: 'DEV', fill: LIGHT_COLORS.dev, on: LIGHT_COLORS['dev-on'] },
}

const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256]
const FAVICON_SIZES = [16, 32, 48]
const ICNS_SIZES = [16, 32, 128, 256, 512]
const EXTENSION_SIZES = [16, 32, 48, 96, 128]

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

// A word as outlines, since actool and the committed SVGs can't count on a font. Drawn in the Sans starter
// resume's font, which the repo already ships.
const outlines = new Map<string, { d: string; x: number; y: number; w: number; h: number }>()
function outline(word: string) {
    let found = outlines.get(word)
    if (!found) {
        const text = new Resvg(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200">` +
                `<text x="0" y="150" font-size="100" letter-spacing="6">${word}</text></svg>`,
            { font: { loadSystemFonts: false, fontFiles: [TAG_FONT] } },
        )
        const d = [...text.toString().matchAll(/ d="([^"]+)"/g)].map((m) => m[1]).join(' ')
        const box = text.getBBox()
        if (!d || !box) throw new Error(`No outlines for "${word}" from ${TAG_FONT}`)
        found = { d, x: box.x, y: box.y, w: box.width, h: box.height }
        outlines.set(word, found)
    }
    return found
}

// The tag across the foot of a square plate at (offset, offset). Its top edge snaps to a whole pixel.
function tagBand(tag: Tag, offset: number, plate: number, withWord: boolean): string {
    const height = Math.round(plate * TAG_BAND)
    const top = offset + plate - height
    const band = `<rect x="${offset}" y="${top}" width="${plate}" height="${height}" fill="${tag.fill}"/>`
    if (!withWord) return band
    const { d, x, y, w, h } = outline(tag.word)
    const scale = (plate * TAG_CAP_HEIGHT) / h
    const left = offset + (plate - w * scale) / 2 - x * scale
    const up = top + (height - h * scale) / 2 - y * scale
    return `${band}<path transform="translate(${left} ${up}) scale(${scale})" d="${d}" fill="${tag.on}"/>`
}

// The logo on a dark plate, readable on any background. Offsets snap to whole pixels so
// edges don't blur at small sizes.
function onPlate(
    size: number,
    margin: number,
    radius: number,
    tag?: Tag,
    logoSvg = iconLogoAt(size),
    logoScale = PLATE_LOGO_SCALE,
): Buffer {
    const offset = Math.round(size * margin)
    const plate = size - 2 * offset
    const inset = offset + Math.round((plate * (1 - logoScale)) / 2)
    const inner = size - 2 * inset
    const href = `data:image/svg+xml;base64,${Buffer.from(logoSvg).toString('base64')}`
    const shape = `<rect x="${offset}" y="${offset}" width="${plate}" height="${plate}" rx="${size * radius}"`
    return render(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">` +
            `${shape} fill="${PLATE_COLOR}"/>` +
            `<image href="${href}" x="${inset}" y="${inset}" width="${inner}" height="${inner}"/>` +
            // Clipped to the plate, so the band takes its rounded corners
            (tag
                ? `<clipPath id="plate">${shape}/></clipPath>` +
                  `<g clip-path="url(#plate)">${tagBand(tag, offset, plate, size > SMALL_MAX)}</g>`
                : '') +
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

// CSS's `ease`, cubic-bezier(0.25, 0.1, 0.25, 1), solved for x by bisection.
function ease(x: number): number {
    const curve = (t: number, a: number, b: number) =>
        3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3
    let [low, high] = [0, 1]
    for (let i = 0; i < 30; i++) {
        const mid = (low + high) / 2
        if (curve(mid, 0.25, 0.25) < x) low = mid
        else high = mid
    }
    return curve(low, 0.1, 1)
}

function colorSteps(from: string, to: string, count: number): Rgb[] {
    const channels = [1, 3, 5].map((at) =>
        [from, to].map((hex) => parseInt(hex.slice(at, at + 2), 16)),
    )
    return Array.from(
        { length: count },
        (_, i) => channels.map(([a, b]) => Math.round(a! + ((b! - a!) * i) / (count - 1))) as Rgb,
    )
}

// What Setup.exe shows while it installs: the app's own splash (SplashScreen.vue) in the dark theme with its
// loading bar sweeping. Squirrel's window is as big as the GIF. No other text, since it can't be translated.
function installSplash(): Buffer {
    const [width, height, mark] = [440, 240, 88]
    const { page, line, ink, 'brand-500': barColor } = THEME_COLORS.dark
    // The wordmark's size and gap are AppLogo's shares of the mark. Its file is drawn at font size 100.
    const wordScale = (mark * 0.42) / 100
    const word = { width: 498 * wordScale, height: 80 * wordScale }
    const gap = mark * 0.16
    const left = Math.round((width - mark - gap - word.width) / 2)
    const top = Math.round((height - mark) / 2) - 10
    const image = (name: string, x: number, y: number, w: number, h: number) =>
        `<image href="data:image/svg+xml;base64,${Buffer.from(logo(name)).toString('base64')}" x="${x}" y="${y}" width="${w}" height="${h}"/>`
    const still =
        `<rect width="${width}" height="${height}" fill="${page}"/>` +
        image(LOGO_DARK, left, top, mark, mark) +
        // 40 of the 80 down puts the name level with the mark as AppLogo does
        image(WORDMARK, left + mark + gap, top + mark / 2 - 40 * wordScale, word.width, word.height)

    // The splash's bar, scaled from its 72px mark to this one.
    const scale = mark / 72
    const track = Math.round(SPLASH_LOADER.trackWidthPx * scale)
    const thickness = Math.round(SPLASH_LOADER.thicknessPx * scale)
    const fill = (track * SPLASH_LOADER.fillPct) / 100
    const barX = (width - track) / 2
    const barY = top + mark + Math.round(SPLASH_LOADER.gapPx * scale)
    const bar = (x: number, w: number, color: string) =>
        `<rect x="${x}" y="${barY}" width="${w}" height="${thickness}" rx="${thickness / 2}" fill="${color}"/>`

    const delay = 4
    const count = Math.round(SPLASH_LOADER.sweepMs / (delay * 10))
    const frames = Array.from({ length: count }, (_, i) => {
        const x = barX - fill + ease(i / count) * (track + fill)
        const svg =
            `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
            `<clipPath id="track">${bar(barX, track, line)}</clipPath>` +
            `${still}${bar(barX, track, line)}<g clip-path="url(#track)">${bar(x, fill, barColor)}</g></svg>`
        return new Resvg(svg, { font: { loadSystemFonts: false } }).render().pixels
    })
    // The art's colors and the antialiased steps between them.
    const palette = [
        ...colorSteps(page, ink, 96),
        ...colorSteps(page, '#F5F7F7', 32),
        ...colorSteps(page, '#1FD6B4', 64),
        ...colorSteps(page, line, 16),
        ...colorSteps(line, barColor, 32),
        ...colorSteps(page, barColor, 16),
    ]
    return encodeGif({ width, height, frames, palette, delay })
}

const plated = (tag?: Tag) => memo((size) => onPlate(size, 0, 0, tag))
// Pre-26 macOS shows the .icns unmasked, so it carries Apple's grid itself: an 824px
// rounded rect on a 1024 canvas.
const macPlated = (tag?: Tag) => memo((size) => onPlate(size, 100 / 1024, 185.4 / 1024, tag))
// Windows shows the ICO unmasked, so it brings its own rounded corners. The logo is cropped
// at every size so the side padding is the same share whether the taskbar picks 24px or 256px.
const winPlated = (tag?: Tag) =>
    memo((size) =>
        onPlate(
            size,
            0,
            WIN_RADIUS,
            tag,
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
function writeIcns(file: string, image: (size: number) => Buffer) {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'two-weeks-icons-'))
    try {
        const iconset = path.join(tmp, 'icon.iconset')
        mkdirSync(iconset)
        for (const size of ICNS_SIZES) {
            writeFileSync(path.join(iconset, `icon_${size}x${size}.png`), image(size))
            writeFileSync(path.join(iconset, `icon_${size}x${size}@2x.png`), image(size * 2))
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

// The hand-made Icon Composer icon with the tag as a group in front of the logo (the first group is the
// front one). Flat, not glass, so the word keeps its contrast; macOS cuts the band to the icon's shape.
function writeTaggedIconComposer(name: string, tag: Tag) {
    const to = path.join(DESKTOP_DIR, `${name}.icon`)
    rmSync(to, { recursive: true, force: true })
    cpSync(path.join(DESKTOP_DIR, `${appIconName('stable')}.icon`), to, { recursive: true })
    const file = path.join(to, 'icon.json')
    const icon = JSON.parse(readFileSync(file, 'utf8')) as { groups: unknown[] }
    icon.groups.unshift({
        layers: [{ glass: false, 'image-name': 'tag.svg', name: 'tag' }],
        shadow: { kind: 'none', opacity: 0 },
        translucency: { enabled: false, value: 0 },
    })
    write(file, `${JSON.stringify(icon, null, 2)}\n`)
    write(
        path.join(to, 'Assets/tag.svg'),
        `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">` +
            `${tagBand(tag, 0, 1024, true)}</svg>\n`,
    )
}

function writeDesktopIcons(channel: BuildChannel, tag?: Tag) {
    const name = appIconName(channel)
    write(path.join(DESKTOP_DIR, `${name}.ico`), packIco(ICO_SIZES, winPlated(tag)))
    write(path.join(DESKTOP_DIR, `${name}.png`), plated(tag)(512))
    writeIcns(path.join(DESKTOP_DIR, `${name}.icns`), macPlated(tag))
    if (tag) writeTaggedIconComposer(name, tag)
}

if (!hasSmallLogo) console.log(`no ${SMALL_LOGO}, using ${ICON_LOGO} at every size`)

writeDesktopIcons('stable')
writeDesktopIcons('beta', TAGS.beta)
writeDesktopIcons('dev', TAGS.dev)
// appdmg picks up the @2x file next to the 1x one for Retina screens.
write(path.join(DMG_DIR, 'background.png'), dmgBackground(1))
write(path.join(DMG_DIR, 'background@2x.png'), dmgBackground(2))
write(path.join(SQUIRREL_DIR, 'install.gif'), installSplash())

write(path.join(WEB_DIR, 'favicon.ico'), packIco(FAVICON_SIZES, icon))
write(path.join(WEB_DIR, 'icon.svg'), themedSvg())
const webPlated = plated()
write(path.join(WEB_DIR, 'apple-touch-icon.png'), webPlated(180))
write(path.join(WEB_DIR, 'icon-192.png'), webPlated(192))
write(path.join(WEB_DIR, 'icon-512.png'), webPlated(512))
write(path.join(WEB_DIR, 'og.png'), ogImage())
write(path.join(WEB_DIR, 'manifest.webmanifest'), `${JSON.stringify(manifest, null, 4)}\n`)

const extensionIcon = readFileSync(path.join(EXTENSION_DIR, 'icon.svg'), 'utf8')
for (const size of EXTENSION_SIZES)
    write(path.join(EXTENSION_DIR, `icon-${size}.png`), render(extensionIcon, size))
