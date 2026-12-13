// Reads a rendered PDF for the resume checks (sc-368) with the renderer's pdf.js, loaded with the first read.
import { readPdfForChecks as read, type PdfText } from '../shared/openResume'

export type ReadPdf = (bytes: Uint8Array) => Promise<PdfText & { pages: number }>

export const readPdfForChecks: ReadPdf = async (bytes) => read(await import('./pdf'), bytes)
