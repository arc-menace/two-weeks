// The template import dialog (sc-316): shows what the package holds and a
// preview, installs only on Install, and discards the staged package otherwise.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import ImportTemplateDialog from '../../../src/components/resume/ImportTemplateDialog.vue'
import type { DocumentImport } from '../../../src/shared/documentPackages'
import type { DocumentFile } from '../../../src/shared/documents'
import { fakeApi, type FakeApi } from '../helpers/api'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

beforeAll(() => {
    Object.assign(HTMLDialogElement.prototype, {
        showModal(this: HTMLDialogElement) {
            this.setAttribute('open', '')
        },
        close(this: HTMLDialogElement) {
            this.removeAttribute('open')
            this.dispatchEvent(new Event('close'))
        },
    })
})

// pdf.js doesn't run under jsdom; this stands in and can report a failure.
const PdfViewStub = defineComponent({
    name: 'PdfView',
    props: { data: { type: Object, default: null } },
    emits: ['failed'],
    setup: () => () => h('div', { class: 'pdf-view' }),
})

const PDF = new Uint8Array([37, 80, 68, 70])

function buildImport(overrides: Partial<DocumentImport> = {}): DocumentImport {
    return {
        token: 'token-1',
        name: 'Modern',
        kind: 'resume',
        fonts: ['Inter-Regular.ttf', 'Inter-Bold.ttf'],
        localFonts: [],
        renamedFonts: [],
        preview: {
            ok: true,
            durationMs: 10,
            pdfPath: '/cache/preview.pdf',
            pages: 1,
            renderedAt: new Date(),
        },
        ...overrides,
    }
}

const FAILED_PREVIEW = {
    ok: false,
    message: 'unknown font family: Inter',
    line: null,
    lastGood: null,
} as const

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
    api.readRenderedPdf.mockResolvedValue(PDF)
    api.discardDocumentPackage.mockResolvedValue(undefined)
    wrapper = mount(ImportTemplateDialog, {
        global: {
            stubs: {
                PdfView: PdfViewStub,
            },
        },
    })
})

afterEach(() => wrapper.unmount())

async function start(opened: DocumentImport | null = buildImport()) {
    api.openDocumentPackage.mockResolvedValue(opened)
    await (wrapper.vm as unknown as { start: () => Promise<void> }).start()
    await flushPromises()
}

const isOpen = () => wrapper.find('dialog').attributes('open') !== undefined
const button = (text: string) => wrapper.findAll('button').find((b) => b.text() === text)!
const details = () =>
    Object.fromEntries(
        wrapper.findAll('dt').map((dt, i) => [dt.text(), wrapper.findAll('dd')[i].text()]),
    )
const alerts = () => wrapper.findAll('[role="alert"]').map((a) => a.text())

describe('opening a package', () => {
    it("shows the package's name, kind and fonts", async () => {
        await start()
        expect(isOpen()).toBe(true)
        expect(wrapper.find('h2').text()).toBe('Import “Modern”')
        expect(details()).toEqual({ Kind: 'Resume', Fonts: 'Inter-Regular.ttf, Inter-Bold.ttf' })
        expect(wrapper.text()).toContain('Fonts go in .fonts in your resume folder')
    })

    it('says "Cover letter" and "None" for a cover letter with no fonts', async () => {
        await start(buildImport({ kind: 'cover-letter', fonts: [] }))
        expect(details()).toEqual({ Kind: 'Cover letter', Fonts: 'None' })
        expect(wrapper.text()).not.toContain('Fonts go in .fonts')
    })

    it('lists the fonts copied from this computer (sc-417)', async () => {
        await start(buildImport({ fonts: [], localFonts: ['Calibri'] }))
        expect(details()).toEqual({
            Kind: 'Resume',
            Fonts: 'None',
            'From this computer': 'Calibri',
        })
        expect(wrapper.text()).toContain('Fonts go in .fonts in your resume folder')
    })

    it('says which fonts install will add under new names (sc-524)', async () => {
        await start(
            buildImport({
                renamedFonts: [{ from: 'Inter-Regular.ttf', to: 'Inter-Regular-2.ttf' }],
            }),
        )
        expect(wrapper.find('[role="note"]').text()).toBe(
            '.fonts already has a different font named Inter-Regular.ttf, so this one will be added as Inter-Regular-2.ttf.',
        )
    })

    it('shows no rename note when no font clashes', async () => {
        await start()
        expect(wrapper.find('[role="note"]').exists()).toBe(false)
    })

    it('shows the rendered preview', async () => {
        await start()
        expect(api.readRenderedPdf).toHaveBeenCalledWith('/cache/preview.pdf')
        expect(wrapper.findComponent(PdfViewStub).props('data')).toEqual(PDF)
    })

    it('stays closed when the file dialog is cancelled', async () => {
        await start(null)
        expect(isOpen()).toBe(false)
        expect(wrapper.find('form').exists()).toBe(false)
    })
})

describe('a preview failure', () => {
    it('shows why the preview did not render', async () => {
        await start(buildImport({ preview: FAILED_PREVIEW }))
        expect(api.readRenderedPdf).not.toHaveBeenCalled()
        expect(alerts()).toEqual(["The preview didn't render: unknown font family: Inter"])
        expect(wrapper.findComponent(PdfViewStub).exists()).toBe(false)
    })

    it('shows why the PDF could not be read', async () => {
        api.readRenderedPdf.mockRejectedValue(new Error('ENOENT: no such file'))
        await start()
        expect(alerts()).toEqual(["The preview didn't render: ENOENT: no such file"])
    })

    it('shows why the PDF could not be drawn', async () => {
        await start()
        wrapper.findComponent(PdfViewStub).vm.$emit('failed', "the file can't be read as a PDF")
        await flushPromises()
        expect(alerts()).toEqual(["The preview didn't render: the file can't be read as a PDF"])
    })

    it('still allows Install', async () => {
        await start(buildImport({ preview: FAILED_PREVIEW }))
        expect(button('Install').attributes('disabled')).toBeUndefined()
    })
})

describe('Cancel', () => {
    it('closes and discards the staged package', async () => {
        await start()
        await button('Cancel').trigger('click')
        await flushPromises()
        expect(isOpen()).toBe(false)
        expect(api.discardDocumentPackage).toHaveBeenCalledWith('token-1')
        expect(api.installDocumentPackage).not.toHaveBeenCalled()
        expect(wrapper.emitted('installed')).toBeUndefined()
    })
})

describe('Install', () => {
    const FILE = { path: 'Modern/document.md' } as DocumentFile

    it('installs, emits the file and closes without discarding', async () => {
        api.installDocumentPackage.mockResolvedValue(FILE)
        await start()
        await wrapper.find('form').trigger('submit')
        await flushPromises()
        expect(api.installDocumentPackage).toHaveBeenCalledWith('token-1')
        expect(wrapper.emitted('installed')).toEqual([[FILE]])
        expect(isOpen()).toBe(false)
        expect(api.discardDocumentPackage).not.toHaveBeenCalled()
    })

    it('shows why it failed and stays open', async () => {
        api.installDocumentPackage.mockRejectedValue(
            new Error(
                "Error invoking remote method 'documents:installPackage': Error: The package expired.",
            ),
        )
        await start()
        await wrapper.find('form').trigger('submit')
        await flushPromises()
        expect(alerts()).toContain('The package expired.')
        expect(isOpen()).toBe(true)
        expect(wrapper.emitted('installed')).toBeUndefined()
        expect(api.discardDocumentPackage).not.toHaveBeenCalled()
    })

    it('discards a later package cancelled after an earlier one installed', async () => {
        api.installDocumentPackage.mockResolvedValue(FILE)
        await start()
        await wrapper.find('form').trigger('submit')
        await flushPromises()
        await start(buildImport({ token: 'token-2' }))
        await button('Cancel').trigger('click')
        await flushPromises()
        expect(api.discardDocumentPackage).toHaveBeenCalledExactlyOnceWith('token-2')
    })
})
