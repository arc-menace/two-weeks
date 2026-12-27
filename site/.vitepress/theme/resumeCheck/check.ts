// The resume check's working half: the app's own parser (src/shared/openResume), run on a PDF in
// the visitor's browser. Loaded after the page, since pdf.js is most of its size.
import {
    getDocument,
    GlobalWorkerOptions,
    OPS,
    PDFWorker,
    type PDFDocumentProxy,
} from 'pdfjs-dist/legacy/build/pdf.mjs'
// The legacy build, for phones a few years old.
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import {
    parseResume,
    readPdfForChecks,
    type Resume,
    type ResumeSectionToLines,
} from '../../../../src/shared/openResume'

/** Longer than any resume, short enough that a phone can draw it. */
export const MAX_PAGES = 12

/** Replacement and private use characters: glyphs with no text behind them, as the app counts them. */
const UNREADABLE = /[\uFFFD\uE000-\uF8FF]/g

export type Checked = {
    pages: number
    /** The text in the order a parser meets it; a line's pieces are joined by a wide space. */
    lines: string[]
    /** Null when the PDF has no text. */
    found: Found | null
    /** Pictures the pages draw, whose text no parser reads. */
    images: number
    /** Characters with no text behind them, such as an icon font's. */
    unreadable: number
    draw(page: number, canvas: HTMLCanvasElement, width: number): Promise<void>
    close(): void
}

export type Found = {
    name: string
    email: string
    phone: string
    location: string
    link: string
    sections: string[]
    jobs: { title: string; company: string; date: string; points: number }[]
    schools: { school: string; degree: string; date: string }[]
    skills: string[]
}

export type CheckFailure = 'locked' | 'notPdf' | 'tooLong' | 'failed'

export class CheckError extends Error {
    constructor(readonly reason: CheckFailure) {
        super(reason)
    }
}

let worker: PDFWorker | undefined

/** Resolves once everything the check needs has arrived, so it works from then on without a network. */
export async function prepare() {
    GlobalWorkerOptions.workerSrc = workerUrl
    worker ??= new PDFWorker()
    await worker.promise
}

async function open(bytes: Uint8Array) {
    await prepare()
    const task = getDocument({ data: bytes, worker, fontExtraProperties: true, verbosity: 0 })
    try {
        return { task, pdf: await task.promise }
    } catch (error) {
        void task.destroy()
        const name = error instanceof Error ? error.name : ''
        if (name === 'PasswordException') throw new CheckError('locked')
        throw new CheckError(name === 'InvalidPDFException' ? 'notPdf' : 'failed')
    }
}

export async function checkResume(bytes: Uint8Array): Promise<Checked> {
    const { task, pdf } = await open(bytes)
    try {
        if (pdf.numPages > MAX_PAGES) throw new CheckError('tooLong')
        // The document is already open, and stays open to be drawn.
        const opened = { promise: Promise.resolve(pdf), destroy: () => {} }
        const text = await readPdfForChecks({ OPS, getDocument: () => opened }, new Uint8Array())
        const all = text.textItems.map((item) => item.text).join('')
        const parsed = /\p{L}/u.test(all) ? parseResume(text.textItems) : null
        return {
            pages: pdf.numPages,
            lines: (parsed?.lines ?? [])
                .map((line) => line.map((item) => item.text.trim()).join('   '))
                // A bullet is a piece of its own, but it isn't a gap worth showing.
                .map((line) => line.replace(/([•●▪◦‣]) {3}/g, '$1 '))
                .filter(Boolean),
            found: parsed && foundIn(parsed.resume, parsed.sections),
            images: text.images,
            unreadable: all.match(UNREADABLE)?.length ?? 0,
            draw: (page, canvas, width) => draw(pdf, page, canvas, width),
            close: () => void task.destroy(),
        }
    } catch (error) {
        void task.destroy()
        throw error instanceof CheckError ? error : new CheckError('failed')
    }
}

function foundIn({ profile, ...resume }: Resume, sections: ResumeSectionToLines): Found {
    return {
        name: profile.name.trim(),
        email: profile.email.trim(),
        phone: profile.phone.trim(),
        location: profile.location.trim(),
        link: profile.url.trim(),
        // `profile` is the parser's own name for everything above the first heading.
        sections: Object.keys(sections).filter((name) => name !== 'profile'),
        jobs: resume.workExperiences.map((job) => ({
            title: job.jobTitle.trim(),
            company: job.company.trim(),
            date: job.date.trim(),
            points: job.descriptions.length,
        })),
        schools: resume.educations.map(({ school, degree, date }) => ({
            school: school.trim(),
            degree: degree.trim(),
            date: date.trim(),
        })),
        skills: [
            ...resume.skills.featuredSkills.map(({ skill }) => skill),
            ...resume.skills.descriptions,
        ].filter((skill) => skill.trim()),
    }
}

async function draw(pdf: PDFDocumentProxy, n: number, canvas: HTMLCanvasElement, width: number) {
    const page = await pdf.getPage(n)
    // Two device pixels each is sharp enough, and a phone's third would more than double the memory.
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    const scale = (width * ratio) / page.getViewport({ scale: 1 }).width
    const viewport = page.getViewport({ scale })
    canvas.width = Math.floor(viewport.width)
    canvas.height = Math.floor(viewport.height)
    await page.render({ canvas, viewport }).promise
    page.cleanup()
}
