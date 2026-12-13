// The render preview's corner note (sc-272): a render reused from the cache
// says so instead of a time it didn't take.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import RenderPreview from '../../../src/components/resume/RenderPreview.vue'
import type { OpenDocument, PreviewApi } from '../../../src/composables/openDocuments'
import type { ReadPdf } from '../../../src/composables/resumeChecks'
import { useResumeLayout } from '../../../src/composables/resumeLayout'
import type { RenderResult } from '../../../src/shared/render'
import type { ResumeValidationSettings } from '../../../src/shared/resumeValidation'

// pdf.js doesn't run under jsdom.
const PdfViewStub = defineComponent({ name: 'PdfView', setup: () => () => h('div') })

let wrapper: VueWrapper

type Checks = {
    reader?: ReadPdf
    validation?: ResumeValidationSettings
    keywords?: string[] | null
    markdown?: string
}

async function mountPreview(
    render: RenderResult | null,
    extra: Partial<OpenDocument> = {},
    checks: Checks = {},
) {
    const doc = {
        path: 'Resume',
        name: 'Resume',
        model: { getValue: () => checks.markdown ?? '' },
        rendering: false,
        outOfDate: false,
        render,
        ...extra,
    } as OpenDocument
    const api = {
        readRenderedPdf: vi.fn().mockResolvedValue(new Uint8Array([1])),
        readPdf: vi.fn(),
    } as unknown as PreviewApi
    wrapper = mount(RenderPreview, {
        props: {
            doc,
            api,
            reader: checks.reader ?? (() => Promise.reject(new Error('no pdf.js under jsdom'))),
            validation: checks.validation,
            keywords: checks.keywords,
        },
        global: {
            stubs: {
                PdfView: PdfViewStub,
                RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
            },
        },
    })
    await flushPromises()
}

const ok = (overrides: Partial<Extract<RenderResult, { ok: true }>> = {}): RenderResult => ({
    ok: true,
    durationMs: 420,
    pdfPath: '/cache/resume.pdf',
    pages: 1,
    renderedAt: new Date(),
    notices: [],
    ...overrides,
})

afterEach(() => {
    wrapper.unmount()
    useResumeLayout().showChecks = false
})

describe('the header controls', () => {
    const named = (label: string) => wrapper.find(`button[aria-label="${label}"]`)

    it('rerenders from an icon button, disabled during a render (RES-25)', async () => {
        await mountPreview(ok())
        await named('Rerender').trigger('click')
        expect(wrapper.emitted('rerender')).toHaveLength(1)
        wrapper.unmount()
        await mountPreview(ok(), { rendering: true })
        expect(named('Rerender').attributes('disabled')).toBeDefined()
    })

    it('keeps the Auto-render switch in the Render options menu (RES-24)', async () => {
        await mountPreview(ok())
        const menu = wrapper.find(`#${named('Render options').attributes('popovertarget')}`)
        const toggle = menu.find('[role="switch"]')
        expect(toggle.attributes('aria-label')).toBe('Auto-render')
        const layout = useResumeLayout()
        const before = layout.autoRender
        await toggle.trigger('click')
        expect(layout.autoRender).toBe(!before)
        layout.autoRender = before
    })
})

describe('the corner note', () => {
    it('says "Unchanged since last render" for a cached render', async () => {
        await mountPreview(ok({ cached: true }))
        expect(wrapper.text()).toContain('Unchanged since last render')
        expect(wrapper.text()).not.toContain('Rendered in')
    })

    it('gives the time for a fresh render', async () => {
        await mountPreview(ok())
        expect(wrapper.text()).toContain('Rendered in 420 ms')
        expect(wrapper.text()).not.toContain('Unchanged since last render')
    })

    it('is hidden while a render runs', async () => {
        await mountPreview(ok({ cached: true }), { rendering: true })
        expect(wrapper.text()).not.toContain('Unchanged since last render')
    })

    it('is hidden when the render failed', async () => {
        await mountPreview({ ok: false, message: 'bad', line: null, lastGood: null })
        expect(wrapper.text()).not.toContain('Unchanged since last render')
        expect(wrapper.text()).not.toContain('Rendered in')
    })
})

describe('"Go to line" on a failed render', () => {
    const failed = (line: number | null, styleLine: number | null): RenderResult => ({
        ok: false,
        message: 'bad',
        line,
        styleLine,
        lastGood: null,
    })

    it('goes to the markdown line', async () => {
        await mountPreview(failed(9, null))
        await wrapper.find('[role="alert"] button').trigger('click')
        expect(wrapper.emitted('goToLine')).toEqual([[9]])
        expect(wrapper.emitted('goToStyleLine')).toBeUndefined()
    })

    it('goes to the style line in the Style tab (sc-318)', async () => {
        await mountPreview(failed(null, 3))
        const button = wrapper.find('[role="alert"] button')
        expect(button.text()).toBe('Go to line 3')
        await button.trigger('click')
        expect(wrapper.emitted('goToStyleLine')).toEqual([[3]])
        expect(wrapper.emitted('goToLine')).toBeUndefined()
    })

    it('offers no button when neither line is known', async () => {
        await mountPreview(failed(null, null))
        expect(wrapper.find('[role="alert"] button').exists()).toBe(false)
    })
})

describe('notices on a render (sc-417)', () => {
    const MISSING = "Font “Inter” isn't available, so the style's fallback was used"
    // The toolbar is a status region too.
    const notice = () => wrapper.findAll('[role="status"]').find((n) => n.text().includes(MISSING))

    it('shows a missing font and goes to its front matter line', async () => {
        await mountPreview(ok({ notices: [{ message: MISSING, line: 4 }] }))
        await notice()!.find('button').trigger('click')
        expect(wrapper.emitted('goToLine')).toEqual([[4]])
    })

    it('offers no button without a line', async () => {
        await mountPreview(ok({ notices: [{ message: MISSING, line: null }] }))
        expect(notice()!.find('button').exists()).toBe(false)
    })

    it('is hidden when the render failed', async () => {
        const lastGood = { pdfPath: '/p.pdf', pages: 1, renderedAt: new Date() }
        await mountPreview({
            ok: false,
            message: 'bad',
            line: null,
            lastGood: { ...lastGood, notices: [{ message: MISSING, line: 4 }] },
        })
        expect(wrapper.text()).not.toContain(MISSING)
    })
})

describe('resume checks (sc-368)', () => {
    /** One line of text per entry, each ending its line. */
    const read = (lines: string[], pages = 1): ReadPdf =>
        vi.fn().mockResolvedValue({
            pages,
            images: 0,
            textItems: lines.map((text, i) => ({
                text,
                x: 50,
                y: 700 - i * 14,
                width: text.length * 5,
                height: 10,
                fontName: 'Serif-Regular',
                hasEOL: true,
            })),
        })
    const LETTER = '---\nkind: cover-letter\n---\n\nDear Hiring Manager,\n'
    const letter = (pages = 1) => read(['Dear Hiring Manager,', 'I am writing to apply.'], pages)
    const settings = (
        overrides: Partial<ResumeValidationSettings> = {},
    ): ResumeValidationSettings => ({
        disabled: [],
        maxPages: 1,
        maxFileSizeKb: 1024,
        ...overrides,
    })

    const checksButton = () => wrapper.findAll('button[aria-expanded]').at(0)
    const panel = () => wrapper.find('[aria-label="Resume checks"]')
    const rows = () => panel().findAll('li[data-status]')

    it('counts every check as passed when nothing warns', async () => {
        await mountPreview(ok(), {}, { reader: letter(), markdown: LETTER })
        expect(checksButton()?.text()).toBe('6/6')
        expect(checksButton()?.attributes('aria-label')).toBe('6 of 6 resume checks passed')
        expect(checksButton()?.classes()).not.toContain('text-warning')
    })

    it('counts the checks that passed, in the warning color when one warns', async () => {
        await mountPreview(ok({ pages: 3 }), {}, { reader: letter(3), markdown: LETTER })
        expect(checksButton()?.text()).toBe('5/6')
        expect(checksButton()?.classes()).toContain('text-warning')
    })

    it('says in its tooltip whether a click shows or hides the list', async () => {
        await mountPreview(ok(), {}, { reader: letter(), markdown: LETTER })
        expect(checksButton()?.attributes('title')).toBe('Show the resume checks')
        await checksButton()!.trigger('click')
        expect(checksButton()?.attributes('title')).toBe('Hide the resume checks')
    })

    it('reads the PDF it loaded', async () => {
        const reader = letter()
        await mountPreview(ok(), {}, { reader, markdown: LETTER })
        expect(reader).toHaveBeenCalledWith(new Uint8Array([1]))
    })

    it('warns that the text could not be read when the read fails', async () => {
        await mountPreview(ok(), {}, { markdown: LETTER })
        expect(checksButton()?.text()).toBe('4/5')
        await checksButton()!.trigger('click')
        expect(panel().text()).toContain("The PDF's text couldn't be read.")
    })

    it('has no button before a PDF has loaded', async () => {
        await mountPreview(null, {}, { reader: letter() })
        expect(checksButton()).toBeUndefined()
    })

    it('has no button with every check for the kind off', async () => {
        const validation = settings({
            disabled: ['pages', 'fileSize', 'text', 'placeholders', 'hidden', 'fonts'],
        })
        await mountPreview(ok(), {}, { reader: letter(), markdown: LETTER, validation })
        expect(checksButton()).toBeUndefined()
    })

    it('opens and closes the list, remembering it', async () => {
        await mountPreview(ok(), {}, { reader: letter(), markdown: LETTER })
        expect(panel().exists()).toBe(false)
        await checksButton()!.trigger('click')
        expect(panel().exists()).toBe(true)
        expect(checksButton()?.attributes('aria-expanded')).toBe('true')
        expect(useResumeLayout().showChecks).toBe(true)
        await checksButton()!.trigger('click')
        expect(panel().exists()).toBe(false)
    })

    it('lists a row per check with its status, name and message', async () => {
        await mountPreview(ok({ pages: 2 }), {}, { reader: letter(2), markdown: LETTER })
        await checksButton()!.trigger('click')
        expect(rows().map((li) => li.attributes('data-status'))).toEqual([
            'warn',
            'pass',
            'pass',
            'pass',
            'pass',
            'pass',
        ])
        expect(rows()[0].text()).toContain('Page count')
        expect(rows()[0].text()).toContain('2 pages; the limit is 1.')
        expect(rows()[4].text()).toContain('No images or tables.')
        expect(rows()[5].text()).toContain('Every font is available.')
    })

    it("warns about a missing font from the render's notices, with its line (sc-426)", async () => {
        const notices = [{ message: 'Font “Inter” isn’t available', line: 4, font: 'Inter' }]
        await mountPreview(ok({ notices }), {}, { reader: letter(), markdown: LETTER })
        expect(checksButton()?.text()).toBe('5/6')
        await checksButton()!.trigger('click')
        const fonts = rows().find((li) => li.text().includes('Fonts'))!
        expect(fonts.attributes('data-status')).toBe('warn')
        expect(fonts.text()).toContain("1 font isn't available, so the PDF uses a fallback.")
        expect(fonts.text()).toContain('“Inter” (line 4)')
    })

    it('runs the resume checks on a resume, with the listing skills', async () => {
        const reader = read(['Jane Doe', 'Built services in Go'])
        await mountPreview(ok(), {}, { reader, keywords: ['Go', 'Rust'] })
        await checksButton()!.trigger('click')
        expect(rows()).toHaveLength(11)
        const skills = rows().find((li) => li.text().includes('Listing skills'))!
        expect(skills.text()).toContain("1 of 2 listing skills isn't in the resume.")
        expect(skills.text()).toContain('Rust')
    })

    it('skips the listing skills for a document no application links', async () => {
        await mountPreview(ok(), {}, { reader: read(['Jane Doe']) })
        await checksButton()!.trigger('click')
        const skills = rows().find((li) => li.text().includes('Listing skills'))!
        expect(skills.attributes('data-status')).toBe('skipped')
        expect(skills.text()).toContain('Not linked to an application.')
    })

    it('has no listing skills row on a template', async () => {
        const markdown = '---\ntemplate: true\n---\n\n## Experience\n'
        await mountPreview(ok(), {}, { reader: read(['Jane Doe']), markdown })
        await checksButton()!.trigger('click')
        expect(rows()).toHaveLength(9)
        expect(rows().some((li) => li.text().includes('Listing skills'))).toBe(false)
    })

    it('puts the name and the message on separate lines', async () => {
        await mountPreview(ok(), {}, { reader: letter(), markdown: LETTER })
        await checksButton()!.trigger('click')
        const row = rows()[0]
        expect(row.find('.font-medium').text()).toBe('Page count')
        expect(row.find('p').text()).toBe('1 page')
    })

    it('links to the settings under the list', async () => {
        await mountPreview(ok(), {}, { reader: letter(), markdown: LETTER })
        await checksButton()!.trigger('click')
        const link = panel().find('a')
        expect(link.text()).toBe('Choose which checks run')
        expect(link.attributes('href')).toBe('/settings#resume-checks')
    })

    describe('the page limit', () => {
        const pageCheck = async () => {
            await checksButton()!.trigger('click')
            return rows().find((li) => li.text().includes('Page count'))
        }

        it('warns above the limit', async () => {
            await mountPreview(ok({ pages: 2 }), {}, { reader: letter(2), markdown: LETTER })
            expect((await pageCheck())?.attributes('data-status')).toBe('warn')
        })

        it('follows the limit in the settings', async () => {
            const validation = settings({ maxPages: 2 })
            await mountPreview(ok({ pages: 2 }), {}, { reader: letter(2), validation })
            expect((await pageCheck())?.attributes('data-status')).toBe('pass')
        })

        it("follows the document's own max-pages over the settings (sc-294)", async () => {
            const markdown = '---\nkind: cover-letter\nmax-pages: 2\n---\n\nDear Hiring Manager,\n'
            await mountPreview(ok({ pages: 2 }), {}, { reader: letter(2), markdown })
            expect((await pageCheck())?.attributes('data-status')).toBe('pass')
        })

        it('falls back to the settings with an invalid max-pages', async () => {
            const markdown = '---\nkind: cover-letter\nmax-pages: 0\n---\n\nDear Hiring Manager,\n'
            await mountPreview(ok({ pages: 2 }), {}, { reader: letter(2), markdown })
            expect((await pageCheck())?.text()).toContain('2 pages; the limit is 1.')
        })

        it('has no row with the page count check off', async () => {
            const validation = settings({ disabled: ['pages'] })
            await mountPreview(ok({ pages: 5 }), {}, { reader: letter(5), validation })
            expect(await pageCheck()).toBeUndefined()
        })
    })
})
