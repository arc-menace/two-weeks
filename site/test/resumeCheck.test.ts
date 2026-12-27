import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'

// Vite's address for the worker is the dev server's; here pdf.js needs the file.
vi.mock('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url', () => ({
    default: pathToFileURL(
        createRequire(import.meta.url).resolve('pdfjs-dist/legacy/build/pdf.worker.min.mjs'),
    ).href,
}))

const { checkResume } = await import('../.vitepress/theme/resumeCheck/check')

const sample = async (name: string) => {
    const file = await readFile(new URL(`../public/samples/${name}.pdf`, import.meta.url))
    const checked = await checkResume(new Uint8Array(file))
    close = checked.close
    return checked
}
let close = () => {}
afterEach(() => close())

describe('checkResume', () => {
    it('finds everything in the one-column sample', async () => {
        const { found, images, unreadable } = await sample('one-column-resume')
        expect(found).toMatchObject({ name: 'Jordan Avery', phone: '(303) 555-0142' })
        expect(found!.jobs).toHaveLength(2)
        expect(found!.jobs[0]).toEqual({
            title: 'Operations Coordinator',
            company: 'Tidewell Supply Co.',
            date: 'Mar 2022 - Present',
            points: 3,
        })
        expect(found!.schools).toHaveLength(1)
        expect({ images, unreadable }).toEqual({ images: 0, unreadable: 0 })
    })

    it('shows the two-column sample run together', async () => {
        const { found, lines } = await sample('two-column-resume')
        expect(lines[0]).toBe('CONTACT   Jordan Avery')
        expect(found!.name).not.toBe('Jordan Avery')
        expect(found!.jobs).toEqual([])
    })

    it('says why a file that is not a PDF was refused', async () => {
        const text = new TextEncoder().encode('Jordan Avery')
        await expect(checkResume(text)).rejects.toMatchObject({ reason: 'notPdf' })
    })
})
