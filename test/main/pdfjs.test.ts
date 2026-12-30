// Main loads pdf.js without the font scan that kills Electron on Linux (sc-803). The crash itself
// needs Electron on Linux, so this pins what prevents it.
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const seen = vi.hoisted(() => ({ flag: undefined as string | undefined }))
vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => {
    seen.flag = process.env.DISABLE_SYSTEM_FONTS_LOAD
    return { getDocument: vi.fn(), OPS: {} }
})

import { loadPdfjs } from '../../src/main/pdfjs'

afterEach(() => vi.unstubAllEnvs())

describe('loading pdf.js in main', () => {
    it('turns the font scan off for the load only', async () => {
        vi.stubEnv('DISABLE_SYSTEM_FONTS_LOAD', undefined)
        await loadPdfjs()
        expect(seen.flag).toBe('1')
        expect(process.env.DISABLE_SYSTEM_FONTS_LOAD).toBeUndefined()

        vi.stubEnv('DISABLE_SYSTEM_FONTS_LOAD', 'mine')
        await loadPdfjs()
        expect(process.env.DISABLE_SYSTEM_FONTS_LOAD).toBe('mine')
    })

    it('happens nowhere else in main', async () => {
        const root = path.resolve('src/main')
        const files = (await readdir(root, { recursive: true })).filter((f) => f.endsWith('.ts'))
        const importing = []
        for (const file of files)
            if (/['"]pdfjs-dist/.test(await readFile(path.join(root, file), 'utf8')))
                importing.push(file)
        expect(importing).toEqual(['pdfjs.ts'])
    })
})
