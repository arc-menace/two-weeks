// What the renderer learns about the bundled pandoc and typst. Same import rules
// as ipcContract.ts — no electron, no node, no drizzle.

export const RENDER_TOOLS = ['pandoc', 'typst'] as const
export type RenderTool = (typeof RENDER_TOOLS)[number]

export type RenderToolStatus = { ok: true; version: string } | { ok: false; error: string }
export type RenderToolsStatus = Record<RenderTool, RenderToolStatus>

export type RenderedPdf = {
    /** Absolute, in the app's render cache, never the resume folder. */
    pdfPath: string
    /** Null when the PDF's page tree couldn't be read. */
    pages: number | null
    renderedAt: Date
    /**
     * What rendered but not as asked, such as a font that isn't available (sc-417). Absent when
     * unknown: a PDF an earlier session left in the cache, with no render behind it.
     */
    notices?: RenderNotice[]
}

/** A non-fatal problem with a render; `line` is the front matter line, when known. */
export type RenderNotice = {
    message: string
    line: number | null
    /** The family a missing-font notice is about, as front matter spells it (sc-426). */
    font?: string
}

export type RenderResult =
    | ({
          ok: true
          durationMs: number
          /** Reused from the cache: nothing it was made from changed (sc-272). */
          cached?: boolean
      } & RenderedPdf)
    | {
          ok: false
          message: string
          /** 1-based line in the markdown, when the error can be traced to one. */
          line: number | null
          /** 1-based line in the document's style.typ or pandoc-template.typ (sc-318). */
          styleLine?: number | null
          /** The last PDF that rendered, which a failure leaves in place. */
          lastGood: RenderedPdf | null
      }
