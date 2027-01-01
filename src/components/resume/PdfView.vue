<template>
    <!-- The gutter keeps the width the pages fit from changing with the scrollbar: without it a page
         that only just overflows shrinks, loses the bar, grows and overflows again, forever. -->
    <div
        ref="scroller"
        class="bg-card h-full overflow-auto [scrollbar-gutter:stable]"
        @wheel="onWheel"
        @scroll.passive="onScroll"
    >
        <div ref="pages" class="flex w-fit min-w-full flex-col items-center gap-3 p-3"></div>
    </div>
</template>

<script setup lang="ts">
// Draws a PDF's pages to canvases with pdf.js, with its web links laid over them. New bytes for the same `viewKey`
// are drawn off screen and swapped in at the same scroll offset, so a re-render
// doesn't jump back to page 1. Scroll is kept per key while the view lives. A view with no width
// (its tab is hidden) draws nothing until it shows. Mod+scroll (or a
// pinch, which arrives as a Ctrl wheel) zooms on top of the fit: the pages stretch at once and
// redraw sharp once the wheel stops, keeping the spot under the pointer.
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import type { PDFDocumentProxy } from '../../composables/pdf'
import { linkAreas, type PdfLinkArea } from '../../composables/pdfLinks'
import { clampPdfScale, type PdfZoom } from '../../composables/resumeLayout'
import { t } from '../../i18n'

const props = defineProps<{ data: Uint8Array | null; viewKey: string; zoom: PdfZoom }>()
const emit = defineEmits<{ loaded: [pages: number]; failed: [message: string] }>()
/** The wheel's zoom on top of `zoom`'s fit: 1 is the fit. A new document starts at 1. */
const scale = defineModel<number>('scale', { default: 1 })

/** The pages container's padding (p-3). */
const PADDING = 12
const RESIZE_DELAY_MS = 150
const ZOOM_DELAY_MS = 150
/** Per pixel of wheel: a notch (100px) zooms about 18%, a pinch's small steps a little each. */
const ZOOM_RATE = 0.002

const scroller = useTemplateRef<HTMLDivElement>('scroller')
const pagesEl = useTemplateRef<HTMLDivElement>('pages')

let pdf: PDFDocumentProxy | null = null
let shownKey: string | null = null
let generation = 0
/** The generation of a load still parsing or drawing. */
let loadingGen: number | null = null
const scrollByKey = new Map<string, number>()
/** The scale the view wants, ahead of `scale` while the parent catches up. */
let zoomBy = scale.value
/** The scale the shown pages were drawn at; CSS zoom stretches them to `zoomBy` until a redraw. */
let drawnScale = zoomBy
/** The document `zoomBy` was set for; unlike `shownKey`, an empty view doesn't clear it. */
let zoomKey: string | null = null
/** What came while the view had no width, owed when it shows: new bytes, or only a new fit or zoom. */
let stale: 'data' | 'fit' | null = null
/** The observer last saw no width. */
let hidden = false

/** `point`: the spot at `left`/`top` in the view, as fractions of the content, stays put. */
type Keep =
    | { kind: 'offset'; top: number }
    | { kind: 'ratio'; ratio: number }
    | { kind: 'point'; x: number; y: number; left: number; top: number }

// pdf.js words its errors in English, so the user gets a catalog reason and the log gets pdf.js's
function failed(gen: number, err: unknown, stage: 'open' | 'draw') {
    if (gen !== generation) return
    console.warn(`[pdf] couldn't ${stage} the PDF:`, err)
    const locked = err instanceof Error && err.name === 'PasswordException'
    emit(
        'failed',
        t(
            locked
                ? 'resume.pdfView.failed.locked'
                : stage === 'open'
                  ? 'resume.pdfView.failed.unreadable'
                  : 'resume.pdfView.failed.notDrawn',
        ),
    )
}

async function load() {
    const gen = ++generation
    // A hidden tab's body has no size, and pages fitted to none would be swapped in.
    stale = scroller.value?.clientWidth ? null : 'data'
    if (stale) return
    loadingGen = gen
    try {
        await loadAs(gen)
    } finally {
        if (loadingGen === gen) loadingGen = null
    }
}

async function loadAs(gen: number) {
    const key = props.viewKey
    const el = scroller.value
    if (el && shownKey) scrollByKey.set(shownKey, el.scrollTop)
    if (!props.data) {
        clear()
        return
    }
    let next: PDFDocumentProxy
    try {
        const { getDocument } = await import('../../composables/pdf')
        // pdf.js takes ownership of the buffer it is given.
        next = await getDocument({ data: props.data.slice() }).promise
    } catch (err) {
        failed(gen, err, 'open')
        return
    }
    if (gen !== generation) return release(next)
    // Another document starts at its fit.
    if (zoomKey !== null && key !== zoomKey && zoomBy !== 1) {
        zoomBy = 1
        scale.value = 1
    }
    zoomKey = key
    const keep: Keep = { kind: 'offset', top: scrollByKey.get(key) ?? 0 }
    if (await draw(next, gen, keep)) {
        release(pdf)
        pdf = next
        shownKey = key
        emit('loaded', next.numPages)
    } else release(next)
}

function release(doc: PDFDocumentProxy | null) {
    void doc?.loadingTask.destroy()
}

function clear() {
    release(pdf)
    pdf = null
    shownKey = null
    pagesEl.value?.replaceChildren()
}

/** False when a newer load or redraw took over. */
async function draw(doc: PDFDocumentProxy, gen: number, keep: Keep): Promise<boolean> {
    const el = scroller.value
    if (!el) return false
    // Hidden since the load began, or for a redraw.
    if (!el.clientWidth) {
        stale ??= doc === pdf ? 'fit' : 'data'
        return false
    }
    const width = Math.max(el.clientWidth - PADDING * 2, 50)
    // Not clientHeight: a horizontal bar would shrink a zoomed page until the bar goes, then loop.
    const height = Math.max(el.offsetHeight - PADDING * 2, 50)
    const dpr = window.devicePixelRatio || 1
    const zoomed = zoomBy
    const shownPages: HTMLElement[] = []
    try {
        for (let n = 1; n <= doc.numPages; n++) {
            const page = await doc.getPage(n)
            if (gen !== generation) return false
            const base = page.getViewport({ scale: 1 })
            const fit = width / base.width
            const scale =
                (props.zoom === 'page' ? Math.min(fit, height / base.height) : fit) * zoomed
            const viewport = page.getViewport({ scale: scale * dpr })
            const canvas = document.createElement('canvas')
            canvas.width = Math.floor(viewport.width)
            canvas.height = Math.floor(viewport.height)
            canvas.style.width = `${Math.floor(base.width * scale)}px`
            canvas.style.height = `${Math.floor(base.height * scale)}px`
            canvas.className = 'block bg-white'
            canvas.setAttribute('aria-label', t('resume.pdfView.page', { n }))
            canvas.setAttribute('role', 'img')
            await page.render({ canvas, viewport }).promise
            const links = linkAreas(await page.getAnnotations(), page.getViewport({ scale }))
            page.cleanup()
            if (gen !== generation) return false
            const wrap = document.createElement('div')
            wrap.className = 'relative flex-none shadow-card'
            wrap.append(canvas, ...links.map(linkElement))
            shownPages.push(wrap)
        }
    } catch (err) {
        failed(gen, err, 'draw')
        return false
    }
    pagesEl.value?.replaceChildren(...shownPages)
    drawnScale = zoomed
    // The stretch may have changed since the draw began.
    if (zoomBy !== zoomed) stretch()
    restore(el, keep)
    return true
}

function restore(el: HTMLElement, keep: Keep) {
    if (keep.kind === 'point') {
        el.scrollLeft = keep.x * el.scrollWidth - keep.left
        el.scrollTop = keep.y * el.scrollHeight - keep.top
    } else el.scrollTop = keep.kind === 'offset' ? keep.top : keep.ratio * el.scrollHeight
}

/** Where the view's spot at `left`/`top` sits in the content now. */
function pointAt(el: HTMLElement, left: number, top: number): Keep {
    return {
        kind: 'point',
        x: el.scrollWidth ? (el.scrollLeft + left) / el.scrollWidth : 0,
        y: el.scrollHeight ? (el.scrollTop + top) / el.scrollHeight : 0,
        left,
        top,
    }
}

/** Sizes the drawn pages to `zoomBy` by CSS until they are drawn at it. */
function stretch() {
    const ratio = String(zoomBy / drawnScale)
    for (const page of pagesEl.value?.children ?? []) (page as HTMLElement).style.zoom = ratio
}

let zoomTimer: ReturnType<typeof setTimeout> | null = null

function onWheel(event: WheelEvent) {
    const el = scroller.value
    if (!(event.ctrlKey || event.metaKey) || !el || !pdf) return
    // Otherwise Chromium zooms the whole window.
    event.preventDefault()
    const next = clampPdfScale(zoomBy * Math.exp(-event.deltaY * ZOOM_RATE))
    if (next === zoomBy) return
    const rect = el.getBoundingClientRect()
    const left = event.clientX - rect.left
    const top = event.clientY - rect.top
    const keep = pointAt(el, left, top)
    zoomBy = next
    scale.value = next
    stretch()
    restore(el, keep)
    if (zoomTimer) clearTimeout(zoomTimer)
    zoomTimer = setTimeout(() => redraw(pointAt(el, left, top)), ZOOM_DELAY_MS)
}

// A hidden view reads 0, so the offset is kept as it moves rather than read when it is needed.
function onScroll() {
    const el = scroller.value
    if (!hidden && el?.clientWidth && shownKey) scrollByKey.set(shownKey, el.scrollTop)
}

// target=_blank hands the url to the window's open handler, which opens it in the browser.
function linkElement(link: PdfLinkArea) {
    const a = document.createElement('a')
    a.href = link.url
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    a.title = link.url
    a.setAttribute('aria-label', link.url.replace(/^mailto:/i, ''))
    a.className = 'absolute block'
    Object.assign(a.style, {
        left: `${link.left}px`,
        top: `${link.top}px`,
        width: `${link.width}px`,
        height: `${link.height}px`,
    })
    return a
}

/** Same document at a new size: keep the same spot, proportionally unless `keep` says. */
function redraw(keep?: Keep) {
    // Redrawing the old document would supersede the new one; the load reads the size as it draws.
    if (loadingGen === generation) return void load()
    const el = scroller.value
    if (!pdf || !el) return
    const gen = ++generation
    void draw(
        pdf,
        gen,
        keep ?? { kind: 'ratio', ratio: el.scrollHeight ? el.scrollTop / el.scrollHeight : 0 },
    )
}

let resizeTimer: ReturnType<typeof setTimeout> | null = null
let lastSize = ''
const observer = new ResizeObserver(([entry]) => {
    // No width is a hidden tab, not a new size: `lastSize` stays, so showing it again redraws nothing.
    if (!Math.round(entry.contentRect.width)) return void (hidden = true)
    if (hidden) shownAgain()
    const size = `${Math.round(entry.contentRect.width)}x${Math.round(entry.contentRect.height)}`
    if (stale) {
        // The pages it has at another fit keep their spot by ratio, as a redraw while shown does.
        const redrawn = stale === 'fit' && pdf
        stale = null
        lastSize = size
        if (resizeTimer) clearTimeout(resizeTimer)
        return redrawn ? redraw() : void load()
    }
    if (size === lastSize) return
    lastSize = size
    if (resizeTimer) clearTimeout(resizeTimer)
    resizeTimer = setTimeout(() => redraw(), RESIZE_DELAY_MS)
})

/** Back from hidden with the pages it had: the offset may not have come back with them. */
function shownAgain() {
    hidden = false
    const el = scroller.value
    const top = shownKey === null ? undefined : scrollByKey.get(shownKey)
    if (el && top !== undefined && el.scrollTop !== top) el.scrollTop = top
}

watch(() => [props.data, props.viewKey], load)
watch(
    () => props.zoom,
    () => redraw(),
)
// From outside, like a fit button putting it back to 1; the wheel's own changes are already in.
watch(scale, (value) => {
    if (value === zoomBy) return
    zoomBy = value
    if (zoomTimer) clearTimeout(zoomTimer)
    redraw()
})

onMounted(() => {
    observer.observe(scroller.value!)
    void load()
})

onBeforeUnmount(() => {
    generation++
    observer.disconnect()
    if (resizeTimer) clearTimeout(resizeTimer)
    if (zoomTimer) clearTimeout(zoomTimer)
    release(pdf)
    pdf = null
})
</script>
