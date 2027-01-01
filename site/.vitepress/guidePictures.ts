// The guide's screenshots and clips, `npm run guide:shots` takes them: docs/build.md, "Pictures in
// the guide". A page names one as `![what it shows](shot:home)` or `![what it shows](clip:add)`, and
// this finds its file in the page's language and writes it out for light and for dark.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { MarkdownRenderer } from 'vitepress'
import { localeOf } from './i18n/locales'

export const PICTURES_DIR = fileURLToPath(new URL('../public/guide/', import.meta.url))
export const PICTURE_THEMES = ['light', 'dark'] as const

/** `shot:home` as its kind and name, or null for any other image. */
export function parsePicture(src: string): { kind: 'shot' | 'clip'; name: string } | null {
    const match = /^(shot|clip):([a-z-]+)$/.exec(src)
    return match && { kind: match[1] as 'shot' | 'clip', name: match[2]! }
}

/** A WebP's size in pixels, from its header. Chrome writes the plain lossy format, or the extended
 *  one when the picture carries a color profile. */
export function webpSize(file: Buffer): { width: number; height: number } {
    const format = file.toString('latin1', 12, 16)
    if (format === 'VP8 ') {
        return { width: file.readUInt16LE(26) & 0x3fff, height: file.readUInt16LE(28) & 0x3fff }
    }
    if (format === 'VP8X') {
        return { width: file.readUIntLE(24, 3) + 1, height: file.readUIntLE(27, 3) + 1 }
    }
    throw new Error(`Not a WebP this can measure: ${format}`)
}

export function guidePictures(md: MarkdownRenderer) {
    const plainImage = md.renderer.rules.image!
    md.renderer.rules.image = (tokens, at, options, env, self) => {
        const token = tokens[at]!
        const picture = parsePicture(token.attrGet('src') ?? '')
        if (!picture) return plainImage(tokens, at, options, env, self)
        const language = localeOf(env.relativePath ?? '')
        const alt = md.utils.escapeHtml(self.renderInlineAsText(token.children ?? [], options, env))
        return PICTURE_THEMES.map((theme) => {
            const file = `${language}/${picture.name}-${theme}`
            // Reading it also fails the build when it's missing. The size holds the picture's place
            // while it loads, and is half the pixels so that it stays sharp.
            const { width, height } = webpSize(readFileSync(`${PICTURES_DIR}${file}.webp`))
            const size = `width="${Math.round(width / 2)}" height="${Math.round(height / 2)}"`
            const src = `/guide/${file}`
            return picture.kind === 'clip'
                ? `<span class="picture only-${theme}"><video src="${src}.mp4" poster="${src}.webp" ${size} aria-label="${alt}" controls muted loop playsinline preload="none"></video></span>`
                : // The text column is narrower than most shots, so each opens at full size.
                  `<a class="picture only-${theme}" href="${src}.webp" target="_blank"><img src="${src}.webp" ${size} alt="${alt}" loading="lazy" decoding="async"></a>`
        }).join('')
    }
}
