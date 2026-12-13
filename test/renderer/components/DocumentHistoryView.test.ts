// A document's history tab (sc-156): picking a version shows its diff or its
// render, and restoring asks first, then emits the file and reloads the list.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { toRaw } from 'vue'
import type { monaco } from '../../../src/composables/monaco'
import type { DocumentFile, DocumentVersion } from '../../../src/shared/documents'
import { fakeApi, type FakeApi } from '../helpers/api'

// Monaco's theme service reads matchMedia when it starts.
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }))
const { default: DocumentHistoryView } =
    await import('../../../src/components/resume/DocumentHistoryView.vue')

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

// Monaco's diff editor and pdf.js don't run under jsdom; both are auto-stubbed.
const diff = () => wrapper.findComponent({ name: 'DocumentDiff' })
const pdfView = () => wrapper.findComponent({ name: 'PdfView' })

const MODEL = {} as monaco.editor.ITextModel
const PDF = new Uint8Array([37, 80, 68, 70])

const version = (oid: string, message: string, date: string): DocumentVersion => ({
    oid,
    message,
    date: new Date(date),
    path: 'jobs/Acme/Resume',
    edited: true,
})

const VERSIONS = [
    version('b'.repeat(40), 'Edited jobs/Acme/Resume', '2026-10-02T15:30:00'),
    version('a'.repeat(40), 'Created jobs/Acme/Resume', '2026-10-01T09:05:00'),
]

let api: FakeApi
let wrapper: VueWrapper

function mountView(dirty = false) {
    wrapper = mount(DocumentHistoryView, {
        props: { path: 'jobs/Acme/Resume', model: MODEL, dirty, api },
        global: {
            stubs: {
                DocumentDiff: true,
                PdfView: true,
            },
        },
    })
}

beforeEach(() => {
    api = fakeApi()
    api.documentVersions.mockResolvedValue(VERSIONS)
    api.readDocumentVersion.mockResolvedValue('# Old text\n')
    api.readRenderedPdf.mockResolvedValue(PDF)
})

afterEach(() => wrapper.unmount())

const versionButtons = () => wrapper.findAll('nav[aria-label="Versions"] button')
const button = (text: string) => wrapper.findAll('button').find((b) => b.text() === text)!
const confirmDialog = () => wrapper.findAll('dialog').at(-1)!

async function pick(i: number) {
    await versionButtons()[i].trigger('click')
    await flushPromises()
}

describe('the list', () => {
    it('shows each version, the newest marked "(latest)"', async () => {
        mountView()
        await flushPromises()
        expect(api.documentVersions).toHaveBeenCalledWith('jobs/Acme/Resume')
        expect(wrapper.text()).toContain('Versions of Resume')
        expect(versionButtons().map((b) => b.text().includes('(latest)'))).toEqual([true, false])
        expect(versionButtons()[1].text()).toContain('Created jobs/Acme/Resume')
        expect(wrapper.text()).toContain('Pick a version to compare it with the document now.')
    })
})

describe('picking a version', () => {
    it('loads its text into the diff beside the document', async () => {
        mountView()
        await flushPromises()
        await pick(1)
        expect(api.readDocumentVersion).toHaveBeenCalledWith('a'.repeat(40), 'jobs/Acme/Resume')
        expect(diff().props('original')).toBe('# Old text\n')
        expect(toRaw(diff().props('model'))).toBe(MODEL)
        expect((diff().props('labels') as string[])[1]).toBe('Now')
        expect(versionButtons()[1].attributes('aria-current')).toBe('true')
    })

    it("shows why its text couldn't be read, there rather than beside Restore", async () => {
        api.readDocumentVersion.mockRejectedValue(
            new Error("Error invoking remote method 'documents:readVersion': Error: Bad object"),
        )
        mountView()
        await flushPromises()
        await pick(1)
        expect(wrapper.find('[role="alert"]').text()).toBe("Couldn't read this version: Bad object")
        expect(wrapper.find('[role="status"]').text()).toBe('')
        expect(diff().exists()).toBe(false)
    })

    it('keeps a slower read of the version left behind out of the one picked', async () => {
        let first!: (text: string) => void
        api.readDocumentVersion.mockImplementationOnce(
            () => new Promise((resolve) => (first = resolve)),
        )
        mountView()
        await flushPromises()
        await pick(0)
        api.readDocumentVersion.mockResolvedValueOnce('# Older text\n')
        await pick(1)
        first('# Newer text\n')
        await flushPromises()
        expect(diff().props('original')).toBe('# Older text\n')
    })
})

describe('the PDF toggle', () => {
    it('renders the picked version', async () => {
        api.renderDocumentVersion.mockResolvedValue({
            ok: true,
            durationMs: 10,
            pdfPath: '/cache/version.pdf',
            pages: 1,
            renderedAt: new Date(),
        })
        mountView()
        await flushPromises()
        await pick(0)
        await button('PDF').trigger('click')
        await flushPromises()
        expect(api.renderDocumentVersion).toHaveBeenCalledWith('b'.repeat(40), 'jobs/Acme/Resume')
        expect(api.readRenderedPdf).toHaveBeenCalledWith('/cache/version.pdf')
        expect(pdfView().props('data')).toEqual(PDF)
        expect(diff().exists()).toBe(false)
    })

    it('shows why the version did not render', async () => {
        api.renderDocumentVersion.mockResolvedValue({
            ok: false,
            message: 'unknown variable: name',
            line: null,
            lastGood: null,
        })
        mountView()
        await flushPromises()
        await pick(0)
        await button('PDF').trigger('click')
        await flushPromises()
        expect(wrapper.find('[role="alert"]').text()).toBe(
            "Couldn't render this version: unknown variable: name",
        )
        expect(api.readRenderedPdf).not.toHaveBeenCalled()
    })
})

describe('Restore this version', () => {
    const FILE = { path: 'jobs/Acme/Resume', content: '# Old text\n' } as DocumentFile

    it('is disabled until a version is picked', async () => {
        mountView()
        await flushPromises()
        expect(button('Restore this version').attributes('disabled')).toBeDefined()
        await pick(1)
        expect(button('Restore this version').attributes('disabled')).toBeUndefined()
    })

    it('asks first, and Cancel changes nothing', async () => {
        mountView()
        await flushPromises()
        await pick(1)
        await button('Restore this version').trigger('click')
        expect(confirmDialog().attributes('open')).toBeDefined()
        expect(confirmDialog().find('h2').text()).toBe('Restore this version?')
        const message = confirmDialog().find('p').text()
        expect(message).toContain('“Resume” goes back to how it was on')
        expect(message).toContain('The version it replaces stays in the history.')
        expect(message).not.toContain('Your unsaved edits are replaced too.')
        await button('Cancel').trigger('click')
        await flushPromises()
        expect(api.restoreDocumentVersion).not.toHaveBeenCalled()
        expect(wrapper.emitted('restored')).toBeUndefined()
    })

    it('mentions unsaved edits when there are some', async () => {
        mountView(true)
        await flushPromises()
        await pick(1)
        await button('Restore this version').trigger('click')
        expect(confirmDialog().find('p').text()).toContain('Your unsaved edits are replaced too.')
    })

    it('restores, emits the file and reloads the list keeping the pick', async () => {
        api.restoreDocumentVersion.mockResolvedValue(FILE)
        mountView()
        await flushPromises()
        await pick(1)
        const restored = version('c'.repeat(40), 'Restored jobs/Acme/Resume', '2026-10-03T08:00:00')
        api.documentVersions.mockResolvedValue([restored, ...VERSIONS])
        await button('Restore this version').trigger('click')
        await button('Restore').trigger('click')
        await flushPromises()
        expect(api.restoreDocumentVersion).toHaveBeenCalledWith(
            'jobs/Acme/Resume',
            'a'.repeat(40),
            'jobs/Acme/Resume',
        )
        expect(wrapper.emitted('restored')).toEqual([[FILE]])
        expect(api.documentVersions).toHaveBeenCalledTimes(2)
        expect(versionButtons()).toHaveLength(3)
        expect(versionButtons()[2].attributes('aria-current')).toBe('true')
    })

    it('shows why it failed', async () => {
        api.restoreDocumentVersion.mockRejectedValue(
            new Error("Error invoking remote method 'documents:restoreVersion': Error: Disk full"),
        )
        mountView()
        await flushPromises()
        await pick(1)
        await button('Restore this version').trigger('click')
        await button('Restore').trigger('click')
        await flushPromises()
        expect(wrapper.find('[role="status"]').text()).toBe('Disk full')
        expect(wrapper.emitted('restored')).toBeUndefined()
    })

    it('keeps the list up when the reload after it fails', async () => {
        api.restoreDocumentVersion.mockResolvedValue(FILE)
        mountView()
        await flushPromises()
        await pick(1)
        api.documentVersions.mockRejectedValue(new Error('Busy'))
        await button('Restore this version').trigger('click')
        await button('Restore').trigger('click')
        await flushPromises()
        expect(wrapper.find('nav [role="alert"]').text()).toBe('Busy')
        expect(versionButtons()).toHaveLength(2)
        expect(versionButtons()[1].attributes('aria-current')).toBe('true')
    })
})
