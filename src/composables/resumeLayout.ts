// The resume page's per-machine layout: the left panel's width and whether it is collapsed, the preview's auto-render and zoom, the AI chat's
// height and whether it is open, and how its proposed edits show. In localStorage like the sidebar, rather than on the user row.
import { persisted, storedRecord } from './persisted'

export const NAV_MIN_WIDTH = 200
export const NAV_MAX_WIDTH = 480
export const NAV_DEFAULT_WIDTH = 280

const STORAGE_KEY = 'resumeLayout'

export const PDF_ZOOMS = ['width', 'page'] as const
export type PdfZoom = (typeof PDF_ZOOMS)[number]

/** The preview's zoom on top of its fit (RES-376), which isn't kept: 1 is the fit. */
export const PDF_MIN_SCALE = 0.25
export const PDF_MAX_SCALE = 4
export const clampPdfScale = (scale: number) =>
    Math.min(PDF_MAX_SCALE, Math.max(PDF_MIN_SCALE, scale))

/** The zoom buttons' step, which they snap to from a wheel zoom. */
const PDF_SCALE_STEP = 0.25
// Float slack, so 1.25 counts as on a step.
const EPSILON = 1e-9

/** The next step past `scale`: 1 → 1.25, and 1.1 → 1.25 in or 1 out. */
export function steppedPdfScale(scale: number, way: 'in' | 'out') {
    const steps = scale / PDF_SCALE_STEP
    const next = way === 'in' ? Math.floor(steps + EPSILON) + 1 : Math.ceil(steps - EPSILON) - 1
    return clampPdfScale(next * PDF_SCALE_STEP)
}

export type ResumeLayout = {
    navWidth: number
    navCollapsed: boolean
    autoRender: boolean
    pdfZoom: PdfZoom
    /** The preview's list of resume checks is open (sc-368). */
    showChecks: boolean
    /** The AI chat under the editor is open (sc-292). */
    chatOpen: boolean
    chatHeight: number
    /** The AI chat's proposed edits show side by side rather than inline (sc-291). */
    proposalSideBySide: boolean
}

export const CHAT_MIN_HEIGHT = 160
export const CHAT_MAX_HEIGHT = 720
export const CHAT_DEFAULT_HEIGHT = 300

export const clampChatHeight = (height: number) =>
    Math.round(Math.min(CHAT_MAX_HEIGHT, Math.max(CHAT_MIN_HEIGHT, height)))

export const clampNavWidth = (width: number) =>
    Math.round(Math.min(NAV_MAX_WIDTH, Math.max(NAV_MIN_WIDTH, width)))

/** Anything unreadable falls back to the default, field by field. */
export function parseResumeLayout(stored: unknown): ResumeLayout {
    const value = storedRecord(stored)
    return {
        navWidth:
            typeof value.navWidth === 'number' && Number.isFinite(value.navWidth)
                ? clampNavWidth(value.navWidth)
                : NAV_DEFAULT_WIDTH,
        navCollapsed: value.navCollapsed === true,
        autoRender: value.autoRender !== false,
        pdfZoom: PDF_ZOOMS.find((z) => z === value.pdfZoom) ?? 'width',
        showChecks: value.showChecks === true,
        chatOpen: value.chatOpen === true,
        chatHeight:
            typeof value.chatHeight === 'number' && Number.isFinite(value.chatHeight)
                ? clampChatHeight(value.chatHeight)
                : CHAT_DEFAULT_HEIGHT,
        proposalSideBySide: value.proposalSideBySide === true,
    }
}

let shared: ResumeLayout | null = null

/** One copy for every caller, so one part's write can't put back another's stale value. */
export function useResumeLayout() {
    return (shared ??= persisted(STORAGE_KEY, parseResumeLayout).value)
}
