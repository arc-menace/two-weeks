<template>
    <section class="flex flex-col gap-4">
        <div class="flex items-center justify-between gap-3">
            <h2 class="text-lg font-semibold">{{ $t('dev.iconGallery.heading') }}</h2>
            <div class="flex gap-1">
                <button
                    v-for="option in BACKDROPS"
                    :key="option"
                    type="button"
                    class="tw-field rounded-md border px-2 py-0.5 text-sm"
                    :class="backdrop === option ? 'bg-primary text-white' : 'bg-card'"
                    @click="backdrop = option"
                >
                    {{ $t(BACKDROP_LABELS[option]) }}
                </button>
            </div>
        </div>
        <p class="text-ink-soft text-sm">
            {{ $t('dev.iconGallery.intro') }}
        </p>
        <div v-for="group in groups" :key="group.title" class="flex flex-col gap-2">
            <h3 class="font-semibold">{{ group.title }}</h3>
            <div class="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-3">
                <div
                    v-for="item in group.items"
                    :key="item.key"
                    class="border-line flex flex-col gap-2 rounded-md border p-2"
                >
                    <div
                        class="flex h-36 items-center justify-center rounded"
                        :style="BACKDROP_STYLES[backdrop]"
                    >
                        <img
                            v-if="item.src"
                            :src="item.src"
                            :alt="item.name"
                            :class="{ 'rounded-full': item.circle }"
                            :style="imageStyle(item.px)"
                        />
                        <span v-else-if="item.failed" class="text-danger text-xs">
                            {{ $t('dev.iconGallery.couldNotLoad') }}
                        </span>
                        <span v-else class="text-ink-faint text-xs">
                            {{ $t('dev.iconGallery.notAnImage') }}
                        </span>
                    </div>
                    <div class="flex flex-col text-xs">
                        <span class="text-ink font-medium break-all">{{ item.name }}</span>
                        <span v-if="item.px" class="text-ink-soft">
                            {{
                                item.px > MAX_SHOWN
                                    ? $t('dev.iconGallery.sizeShownAt', {
                                          px: item.px,
                                          max: MAX_SHOWN,
                                      })
                                    : $t('dev.iconGallery.size', { px: item.px })
                            }}
                        </span>
                        <span class="text-ink-soft">{{ item.detail }}</span>
                        <span v-if="item.bytes" class="text-ink-faint">
                            {{ formatBytes(item.bytes) }}
                        </span>
                    </div>
                </div>
            </div>
        </div>
    </section>
</template>

<script setup lang="ts">
// Dev-only gallery of the generated app and site icons (sc-129). Files are fetched from
// the Vite dev server, which serves the repo root, so nothing here is bundled. ICO and
// ICNS files are unpacked so each size inside them shows on its own.
import { onMounted, ref, type CSSProperties } from 'vue'
import { formatNumber, t, type MessageKey } from '../../i18n'
import { appIconName } from '../../shared/buildChannel'

interface IconItem {
    key: string
    name: string
    detail: string
    src?: string
    px?: number
    bytes?: number
    circle?: boolean
    failed?: boolean
}

interface Source {
    path: string
    detail: MessageKey
    kind?: 'ico' | 'icns'
    circle?: boolean
}

const BACKDROPS = ['checker', 'light', 'dark'] as const
type Backdrop = (typeof BACKDROPS)[number]
const BACKDROP_LABELS: Record<Backdrop, MessageKey> = {
    checker: 'dev.iconGallery.backdrops.checker',
    light: 'dev.iconGallery.backdrops.light',
    dark: 'dev.iconGallery.backdrops.dark',
}
const BACKDROP_STYLES: Record<Backdrop, Record<string, string>> = {
    checker: {
        background: 'repeating-conic-gradient(#c8c8c8 0 25%, #f4f4f4 0 50%) 0 0 / 16px 16px',
    },
    light: { background: '#ffffff' },
    dark: { background: '#1e1e1e' },
}
const MAX_SHOWN = 128

const backdrop = ref<Backdrop>('checker')
const groups = ref<{ title: string; items: IconItem[] }[]>([])

// What each ICNS type holds, as macOS points (@2x is retina).
const ICNS_POINTS: Record<string, [points: number, retina: boolean]> = {
    ic04: [16, false],
    ic05: [32, false],
    ic07: [128, false],
    ic08: [256, false],
    ic09: [512, false],
    ic10: [512, true],
    ic11: [16, true],
    ic12: [32, true],
    ic13: [128, true],
    ic14: [256, true],
}

function icnsType(type: string) {
    if (type === 'info') return t('dev.iconGallery.plistMetadata')
    const points = ICNS_POINTS[type]
    if (!points) return t('dev.iconGallery.unknownType')
    const [pt, retina] = points
    return t(retina ? 'dev.iconGallery.pointsRetina' : 'dev.iconGallery.points', { pt })
}

function imageStyle(px?: number): CSSProperties {
    const shown = Math.min(px ?? MAX_SHOWN, MAX_SHOWN)
    return {
        width: `${shown}px`,
        height: `${shown}px`,
        imageRendering: px && px <= 64 ? 'pixelated' : 'auto',
    }
}

function formatBytes(bytes: number) {
    return bytes < 1024
        ? t('dev.iconGallery.bytes', { n: formatNumber(bytes) })
        : t('dev.iconGallery.kilobytes', {
              n: formatNumber(bytes / 1024, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
          })
}

const loaded = new Map<string, Promise<Uint8Array>>()
function load(file: string): Promise<Uint8Array> {
    let bytes = loaded.get(file)
    if (!bytes) {
        bytes = fetch(`/${file}`).then(async (response) => {
            if (!response.ok) throw new Error(`${file}: ${response.status}`)
            return new Uint8Array(await response.arrayBuffer())
        })
        loaded.set(file, bytes)
    }
    return bytes
}

function dataUrl(bytes: Uint8Array, type: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as string)
        reader.onerror = () => reject(reader.error ?? new Error('Could not read the icon'))
        reader.readAsDataURL(new Blob([bytes.slice()], { type }))
    })
}

const isPng = (bytes: Uint8Array) =>
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
const pngWidth = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset).getUint32(16)

async function file(path: string, detail: string): Promise<IconItem> {
    const bytes = await load(path)
    const png = isPng(bytes)
    return {
        key: path,
        name: path,
        detail,
        bytes: bytes.length,
        px: png ? pngWidth(bytes) : undefined,
        src: await dataUrl(bytes, png ? 'image/png' : 'image/svg+xml'),
    }
}

// One item per ICO entry. A BMP entry is rewrapped as a one-entry ICO the browser can show.
async function icoEntries(path: string, detail: string): Promise<IconItem[]> {
    const bytes = await load(path)
    const view = new DataView(bytes.buffer, bytes.byteOffset)
    const items: IconItem[] = []
    for (let i = 0; i < view.getUint16(4, true); i++) {
        const entry = 6 + 16 * i
        const px = bytes[entry] || 256
        const size = view.getUint32(entry + 8, true)
        const data = bytes.subarray(
            view.getUint32(entry + 12, true),
            view.getUint32(entry + 12, true) + size,
        )
        let src: string
        if (isPng(data)) {
            src = await dataUrl(data, 'image/png')
        } else {
            const single = new Uint8Array(22 + size)
            single.set(bytes.subarray(0, 6))
            single.set(bytes.subarray(entry, entry + 12), 6)
            new DataView(single.buffer).setUint16(4, 1, true)
            new DataView(single.buffer).setUint32(18, 22, true)
            single.set(data, 22)
            src = await dataUrl(single, 'image/x-icon')
        }
        const name = t('dev.iconGallery.entryName', { path, px })
        items.push({ key: `${path}#${i}`, name, detail, src, px, bytes: size })
    }
    return items
}

// ic04/ic05 hold four PackBits-compressed planes (A, R, G, B) after an 'ARGB' tag.
function decodeArgb(data: Uint8Array, px: number): string | undefined {
    const planes = new Uint8Array(px * px * 4)
    let out = 0
    for (let i = 4; i < data.length && out < planes.length;) {
        const control = data[i++]
        if (control & 0x80) {
            planes.fill(data[i++], out, out + control - 125)
            out += control - 125
        } else {
            planes.set(data.subarray(i, i + control + 1), out)
            i += control + 1
            out += control + 1
        }
    }
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = px
    const context = canvas.getContext('2d')
    if (!context) return undefined
    const image = context.createImageData(px, px)
    const n = px * px
    for (let p = 0; p < n; p++) {
        image.data[p * 4] = planes[n + p]!
        image.data[p * 4 + 1] = planes[2 * n + p]!
        image.data[p * 4 + 2] = planes[3 * n + p]!
        image.data[p * 4 + 3] = planes[p]!
    }
    context.putImageData(image, 0, 0)
    return canvas.toDataURL()
}

async function icnsEntries(path: string, detail: string): Promise<IconItem[]> {
    const bytes = await load(path)
    const view = new DataView(bytes.buffer, bytes.byteOffset)
    const items: IconItem[] = []
    for (let offset = 8; offset + 8 <= bytes.length;) {
        const type = String.fromCharCode(...bytes.subarray(offset, offset + 4))
        const length = view.getUint32(offset + 4)
        if (length < 8) break
        const data = bytes.subarray(offset + 8, offset + length)
        const item: IconItem = {
            key: `${path}#${type}`,
            name: `${path} · ${type}`,
            detail: t('dev.iconGallery.typeDetail', { type: icnsType(type), detail }),
            bytes: data.length,
        }
        if (isPng(data)) {
            item.px = pngWidth(data)
            item.src = await dataUrl(data, 'image/png')
        } else if (type === 'ic04' || type === 'ic05') {
            item.px = type === 'ic04' ? 16 : 32
            item.src = decodeArgb(data, item.px)
        }
        items.push(item)
        offset += length
    }
    return items
}

const DESKTOP_ICONS = (['stable', 'beta', 'dev'] as const).map(
    (channel) => `assets/app-icon/${appIconName(channel)}`,
)

// Keys, not text: this runs at import, before the locale is set.
const GROUPS: { title: MessageKey; sources: Source[] }[] = [
    {
        title: 'dev.iconGallery.groups.sourceLogos',
        sources: [
            { path: 'src/assets/logo/logo-light.svg', detail: 'dev.iconGallery.details.logoLight' },
            { path: 'src/assets/logo/logo-dark.svg', detail: 'dev.iconGallery.details.logoDark' },
        ],
    },
    {
        title: 'dev.iconGallery.groups.desktop',
        sources: DESKTOP_ICONS.flatMap((icon): Source[] => [
            { path: `${icon}.png`, detail: 'dev.iconGallery.details.png' },
            { path: `${icon}.ico`, detail: 'dev.iconGallery.details.ico', kind: 'ico' },
            { path: `${icon}.icns`, detail: 'dev.iconGallery.details.icns', kind: 'icns' },
        ]),
    },
    {
        title: 'dev.iconGallery.groups.macos26',
        sources: [
            {
                path: 'assets/app-icon/icon.icon/Assets/square.svg',
                detail: 'dev.iconGallery.details.square',
            },
            {
                path: 'assets/app-icon/icon.icon/Assets/pivot.svg',
                detail: 'dev.iconGallery.details.pivot',
            },
            {
                path: 'assets/app-icon/icon-beta.icon/Assets/tag.svg',
                detail: 'dev.iconGallery.details.tag',
            },
            {
                path: 'assets/app-icon/icon-dev.icon/Assets/tag.svg',
                detail: 'dev.iconGallery.details.tag',
            },
        ],
    },
    {
        title: 'dev.iconGallery.groups.site',
        sources: [
            { path: 'site/public/icon.svg', detail: 'dev.iconGallery.details.favicon' },
            {
                path: 'site/public/favicon.ico',
                detail: 'dev.iconGallery.details.faviconFallback',
                kind: 'ico',
            },
            {
                path: 'site/public/apple-touch-icon.png',
                detail: 'dev.iconGallery.details.appleTouch',
            },
            { path: 'site/public/icon-192.png', detail: 'dev.iconGallery.details.manifest' },
            {
                path: 'site/public/icon-512.png',
                detail: 'dev.iconGallery.details.manifestMaskable',
            },
            {
                path: 'site/public/icon-512.png',
                detail: 'dev.iconGallery.details.maskableCircle',
                circle: true,
            },
        ],
    },
]

// A file that fails to load shows as a failed card instead of hiding the rest.
async function itemsFor(source: Source): Promise<IconItem[]> {
    const detail = t(source.detail)
    try {
        if (source.kind === 'ico') return await icoEntries(source.path, detail)
        if (source.kind === 'icns') return await icnsEntries(source.path, detail)
        const item = await file(source.path, detail)
        if (!source.circle) return [item]
        const name = t('dev.iconGallery.circleName', { path: source.path })
        return [{ ...item, key: name, name, circle: true }]
    } catch (e) {
        return [{ key: source.path, name: source.path, detail: (e as Error).message, failed: true }]
    }
}

onMounted(async () => {
    groups.value = await Promise.all(
        GROUPS.map(async ({ title, sources }) => ({
            title: t(title),
            items: (await Promise.all(sources.map(itemsFor))).flat(),
        })),
    )
})
</script>
