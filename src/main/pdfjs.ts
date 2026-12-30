// The only way main loads pdf.js. In node it requires @napi-rs/canvas, which scans the system's
// fonts as it loads, and on Linux that scan kills Electron's main process with no error to catch
// (sc-803). Main only reads text, so it needs no fonts.
const NO_FONT_SCAN = 'DISABLE_SYSTEM_FONTS_LOAD'

/** Loaded on first use: pdf.js is large. */
export async function loadPdfjs() {
    const before = process.env[NO_FONT_SCAN]
    process.env[NO_FONT_SCAN] = '1'
    try {
        return await import('pdfjs-dist/legacy/build/pdf.mjs')
    } finally {
        // Programs the app starts inherit its environment.
        if (before === undefined) delete process.env[NO_FONT_SCAN]
        else process.env[NO_FONT_SCAN] = before
    }
}
