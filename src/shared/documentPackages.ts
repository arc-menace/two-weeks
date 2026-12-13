// Shared templates as the renderer sees them (sc-302, sc-316). See docs/documents.md, "Sharing templates".
import type { DocumentKind } from './documents'
import type { RenderResult } from './render'
import type { RenamedFont } from './styleSettings'

/** A template package read and checked but not installed yet. */
export type DocumentImport = {
    token: string
    /** Its `template-name`, else the zip's file name. */
    name: string
    kind: DocumentKind
    /** The font files it brings, for `.fonts/` in the resume folder. */
    fonts: string[]
    /** Families it uses but doesn't bring, copied from this computer's installed fonts (sc-417). */
    localFonts: string[]
    /** Its fonts that `.fonts/` has a different file by that name for, so install numbers them (sc-524). */
    renamedFonts: RenamedFont[]
    preview: RenderResult
}
