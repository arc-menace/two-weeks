// pdf.js for the resume preview, imported with the first PDF shown. The worker is
// a copied asset; if it can't start under file://, pdf.js runs it on the main thread.
import { getDocument, GlobalWorkerOptions, OPS } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl

export { getDocument, OPS }
export type { PDFDocumentProxy } from 'pdfjs-dist'
