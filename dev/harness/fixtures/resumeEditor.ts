// The resume page's tabs over two in-memory documents and a folder PDF. Saves and renders are faked
// and every render shows the same three-page PDF; "Broken" has front matter
// that doesn't parse and fails to render.
import { defineComponent, h, onMounted } from 'vue'

import DocumentTabs from '../../../src/components/resume/DocumentTabs.vue'
import type { PreviewApi } from '../../../src/composables/openDocuments'
import { useOpenFolder, type OpenFolderApi } from '../../../src/composables/openFolder'
import { useResumeLayout } from '../../../src/composables/resumeLayout'
import samplePdf from '../../../test/main/render/fixtures/three-pages.pdf?url'
import { useShortcuts, installShortcuts } from '../../../src/composables/shortcuts'
import { effectiveBindings } from '../../../src/shared/shortcuts'

const files: Record<string, string> = {
    'Classic Resume': `---\ntitle: Jane Doe\nemail: jane@example.com\n---\n\n# Experience\n\n## Acme Corp\n\n- Built things\n- Shipped other things\n`,
    'jobs/Broken': `---\ntitle: [unclosed\n---\n\n# Broken front matter\n`,
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

const api: OpenFolderApi = {
    readDocument: async (path) => ({
        path,
        content: files[path]!,
        id: null,
        kind: 'resume',
        modified: new Date(),
    }),
    writeDocument: async (path, content) => {
        await wait(300)
        files[path] = content.startsWith('---\nid:')
            ? content
            : `---\nid: abc123\n${content.slice(4)}`
        return { path, content: files[path]!, id: 'abc123', kind: 'resume', modified: new Date() }
    },
    documentClosed: async () => undefined,
    readDocumentStyle: async (path) => ({ path, name: 'style.typ', content: '' }),
    styleSchema: async () => ({ kind: 'fixed' }),
    replaceDocumentStyle: async (path) => ({ path, name: 'style.typ', content: '' }),
    writeDocumentStyle: async (path, content) => ({ path, name: 'style.typ', content }),
    saveDocumentAs: async (path, content) => {
        files[path] = content
        return { path, content, id: null, kind: 'resume', modified: new Date() }
    },
    renderDocument: async (path, content) => {
        await wait(800)
        if (path === 'jobs/Broken')
            return {
                ok: false,
                message:
                    'Settings block at the top: Flow sequence in block collection must be sufficiently indented',
                line: 2,
                lastGood: null,
            }
        return {
            ok: true,
            pdfPath: '/tmp/x.pdf',
            pages: Math.ceil((content?.length ?? 0) / 200),
            renderedAt: new Date(),
            durationMs: 800,
        }
    },
}

const previewApi: PreviewApi = {
    readRenderedPdf: async () => new Uint8Array(await (await fetch(samplePdf)).arrayBuffer()),
    readPdf: async () => new Uint8Array(await (await fetch(samplePdf)).arrayBuffer()),
    readApplicationPdf: async () => new Uint8Array(await (await fetch(samplePdf)).arrayBuffer()),
    renderSentDocument: async () => ({
        ok: true,
        pdfPath: '/tmp/x.pdf',
        pages: 1,
        renderedAt: new Date(),
        durationMs: 0,
    }),
}

// Every save rereads the folder index through the store, which reads window.api.
Object.assign(window, { api: { ...window.api, indexDocuments: async () => [] } })

export default defineComponent(() => {
    const layout = useResumeLayout()
    // window.confirm stands in for the page's dialogs: OK saves, Cancel discards.
    const folder = useOpenFolder(api, {
        autoRender: () => layout.autoRender,
        ask: async (message) =>
            confirm(`${message}\nOK saves, Cancel discards.`) ? 'save' : 'discard',
        pickSuccessor: async ({ others }) => others[0]?.path ?? null,
        confirmRemove: async ({ entry }) => confirm(`Delete ${entry.name}?`),
        confirmSave: async (name) => confirm(`Save ${name} first?`),
    })
    const { tabs } = folder
    useShortcuts({
        'documents.save': () => {
            const id = tabs.focusedId.value
            if (id) void tabs.save(id)
        },
    })
    onMounted(async () => {
        installShortcuts(() => effectiveBindings({}, false))
        await tabs.restore({ markdown: new Set(Object.keys(files)), pdf: new Set(['sample.pdf']) })
        if (!tabs.layout.value.recent.length) void tabs.open('markdown', 'Classic Resume')
    })
    return () =>
        h('div', { style: 'height: calc(100vh - 3rem); display: flex; flex-direction: column' }, [
            h('div', { style: 'display: flex; gap: 0.5rem; margin-bottom: 0.5rem' }, [
                ...Object.keys(files).map((path) =>
                    h('button', { onClick: () => tabs.open('markdown', path) }, `Open ${path}`),
                ),
                h('button', { onClick: () => tabs.open('file', 'sample.pdf') }, 'Open sample.pdf'),
            ]),
            h(DocumentTabs, {
                style: 'flex: 1; min-height: 0',
                folder,
                api: previewApi,
            }),
        ])
})
