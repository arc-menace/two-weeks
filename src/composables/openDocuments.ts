// The resume page's open documents: one Monaco model each, so undo, cursor and
// folds survive switching between them. A model lives while either of its tabs
// is open. Which tab shows is the tab layout's (documentTabs.ts).
// Monaco is imported on first open, keeping it out of the startup bundle.
import { computed, markRaw, reactive, ref } from 'vue'
import type * as Monaco from 'monaco-editor/editor/editor.api'
import { parseFrontMatter, withDocumentId, type DocumentFile } from '../shared/documents'
import { frontMatterWarnings } from '../shared/frontMatterWarnings'
import type { RenderResult } from '../shared/render'
import type { StyleSchema } from '../shared/styleSettings'
import * as transition from './documentSync'
import { IDLE, type RenderState } from './documentSync'
import { createBuffer, type FileBuffer } from './fileBuffer'
import { ipcErrorMessage } from './ipcError'
import { t } from '../i18n'

export type DocumentsApi = Pick<
    Window['api'],
    'readDocument' | 'writeDocument' | 'saveDocumentAs' | 'renderDocument' | 'documentClosed'
>
/** What the PDF previews read. */
export type PreviewApi = Pick<
    Window['api'],
    'readRenderedPdf' | 'readPdf' | 'readApplicationPdf' | 'renderSentDocument'
>

export type OpenDocumentsOptions = {
    /** Read on every edit; when false, edits wait for `rerender` or a save. Opening always renders. */
    autoRender?: () => boolean
    /** After the app writes the file, which raises no folder event of its own. */
    onSaved?: (path: string) => void
    /** The saved style's settings, so a front matter key no style reads gets a warning (sc-416).
     *  Null when any key may be read, as by an advanced style. */
    readSchema?: (path: string) => Promise<StyleSchema | null>
}

export type OpenDocument = FileBuffer & {
    path: string
    name: string
    renderState: RenderState
    readonly rendering: boolean
    /** The latest render that wasn't superseded by a newer one. */
    render: RenderResult | null
    /** What the preview shows changed after the text the latest render was given. */
    outOfDate: boolean
    /** The AI's edits waiting for review (sc-291): the preview renders them instead of the buffer. */
    previewText: string | null
    /** The Style form edited it since the last save, which that save tells main for usage (sc-750). */
    styleFormEdited: boolean
    /** `replace`, for the Style form. */
    replaceFromForm(text: string): boolean
}

export const FRONT_MATTER_MARKERS = 'front-matter'
export const SETTING_MARKERS = 'front-matter-settings'

export function useOpenDocuments(
    api: DocumentsApi = window.api,
    { autoRender = () => true, onSaved, readSchema }: OpenDocumentsOptions = {},
) {
    const docs = reactive<OpenDocument[]>([])
    /** Each model's saved style schema; by model, so a rename keeps it. Null until read. */
    const schemas = new WeakMap<Monaco.editor.ITextModel, StyleSchema | null>()
    let monacoApi: typeof Monaco | null = null

    const markAll = (model: Monaco.editor.ITextModel) => {
        if (!monacoApi || model.isDisposed()) return
        markFrontMatter(monacoApi, model)
        markSettings(monacoApi, model, schemas.get(model) ?? null)
    }

    /** The latest read per model, so an older read landing last can't win. */
    const schemaReads = new WeakMap<Monaco.editor.ITextModel, number>()

    /** Reads the saved style's settings again, after the style changed. */
    async function refreshSchema(path: string) {
        const model = find(path)?.model
        if (!model || !readSchema) return
        const read = (schemaReads.get(model) ?? 0) + 1
        schemaReads.set(model, read)
        let schema: StyleSchema | null
        try {
            schema = (await readSchema(path)) ?? null
        } catch {
            schema = null
        }
        if (schemaReads.get(model) !== read) return
        schemas.set(model, schema)
        markAll(model)
    }
    const opening = ref<string | null>(null)
    const openError = ref<string | null>(null)

    const dirty = computed(() => docs.filter((d) => d.dirty))
    const find = (path: string) => docs.find((d) => d.path === path)

    /** False when the read failed; the error is in `openError`. */
    async function open(path: string): Promise<boolean> {
        openError.value = null
        if (find(path)) return true
        opening.value = path
        try {
            const [{ monaco }, file] = await Promise.all([
                import('./monaco'),
                api.readDocument(path),
            ])
            if (find(path)) return true
            const uri = monaco.Uri.from({ scheme: 'two-weeks-document', path: `/${path}` })
            monaco.editor.getModel(uri)?.dispose()
            const model = markRaw(monaco.editor.createModel(file.content, 'markdown', uri))
            docs.push(
                createBuffer(model, file.content, {
                    path,
                    name: path.split('/').pop()!,
                    renderState: IDLE,
                    get rendering() {
                        return this.renderState.kind === 'rendering'
                    },
                    render: null as RenderResult | null,
                    outOfDate: true,
                    previewText: null as string | null,
                    styleFormEdited: false,
                    replaceFromForm(this: FileBuffer & { styleFormEdited: boolean }, text: string) {
                        const edited = this.replace(text)
                        if (edited) this.styleFormEdited = true
                        return edited
                    },
                }),
            )
            const doc = find(path)!
            monacoApi = monaco
            model.onDidChangeContent(() => {
                markAll(model)
                if (autoRender()) render(doc)
                else doc.outOfDate = true
            })
            markAll(model)
            void refreshSchema(path)
            render(doc)
            return true
        } catch (err) {
            openError.value = ipcErrorMessage(err)
            return false
        } finally {
            if (opening.value === path) opening.value = null
        }
    }

    // Main debounces and supersedes per document, resolving superseded calls null,
    // and reuses the cached PDF when nothing changed unless `force`.
    function render(doc: OpenDocument, force = false) {
        const text = previewSource(doc)
        const finished = () => {
            doc.outOfDate = doc.model.isDisposed() || previewSource(doc) !== text
        }
        doc.renderState = transition.renderStarted(doc.renderState)
        api.renderDocument(doc.path, text, force)
            .then((result) => {
                if (!result) return
                doc.render = result
                finished()
            })
            .catch((err) => {
                finished()
                doc.render = {
                    ok: false,
                    message: ipcErrorMessage(err),
                    line: null,
                    lastGood: doc.render?.ok ? doc.render : (doc.render?.lastGood ?? null),
                }
            })
            .finally(() => {
                doc.renderState = transition.renderSettled(doc.renderState)
            })
    }

    const previewSource = (doc: OpenDocument) => doc.previewText ?? doc.model.getValue()

    /** Shows `text` in the preview in place of the buffer, or the buffer again when null. */
    function preview(path: string, text: string | null) {
        const doc = find(path)
        if (!doc || doc.previewText === text) return
        doc.previewText = text
        if (autoRender()) render(doc)
        else doc.outOfDate = true
    }

    /** `force` renders even when nothing changed, as the Rerender button does. */
    function rerender(path: string, force = false) {
        const doc = find(path)
        if (doc) render(doc, force)
    }

    /** For auto-render turning back on. */
    function renderOutOfDate() {
        docs.filter((d) => d.outOfDate && !d.rendering).forEach((d) => render(d))
    }

    /** False when the write failed; the error is on the document. */
    async function save(path: string): Promise<boolean> {
        const doc = find(path)
        if (!doc) return true
        // A clean buffer skips the write, which leaves nothing new to list.
        let wrote = false
        const write = async (text: string) => {
            const fromForm = doc.styleFormEdited
            const file = fromForm
                ? await api.writeDocument(doc.path, text, 'style-form')
                : await api.writeDocument(doc.path, text)
            if (fromForm) doc.styleFormEdited = false
            wrote = true
            return file
        }
        const ok = await doc.save(write, { adopt: adoptId(doc) })
        // A save renders what auto-render left out of date (sc-272).
        if (ok && doc.outOfDate && !doc.rendering) render(doc)
        if (ok && wrote) onSaved?.(doc.path)
        return ok
    }

    /** The first save gives the file an id; put it in the buffer too, as an undoable edit. */
    const adoptId = (doc: OpenDocument) => (file: DocumentFile, sent: string) =>
        file.id && file.content !== sent ? withDocumentId(doc.model.getValue(), file.id) : null

    /** Writes the buffer as a new document; resolves to its path, or null on failure.
     *  The caller moves the tabs over. */
    async function saveAs(path: string, to: string): Promise<string | null> {
        const doc = find(path)
        if (!doc) return null
        let saved: string | null = null
        const write = async (text: string) => {
            const file = await api.saveDocumentAs(to, text)
            saved = file.path
            return file
        }
        if (!(await doc.save(write, { adopt: adoptId(doc), force: true })) || !saved) return null
        onSaved?.(saved)
        return saved
    }

    /** Another program changed the file: a clean buffer takes the new text, a dirty one holds it in
     *  `conflict`. Rejects, leaving the buffer as it was, when the file can't be read. */
    async function reload(path: string) {
        const doc = find(path)
        if (!doc) return
        const file = await api.readDocument(path)
        if (!doc.model.isDisposed()) doc.changedOutside(file)
    }

    /** Rereads every open document, for writes that came without a change list (the CLI). */
    async function reloadAll() {
        // One locked mid-write or gone again is left; the next event says which.
        const reread = (d: OpenDocument) => reload(d.path).catch(() => undefined)
        await Promise.all(docs.filter((d) => !d.missing).map(reread))
    }

    function keepMine(path: string) {
        find(path)?.keepMine()
    }

    function takeTheirs(path: string) {
        find(path)?.takeTheirs()
    }

    function markMissing(path: string) {
        find(path)?.markMissing()
    }

    async function saveAll(): Promise<boolean> {
        const results = await Promise.all(dirty.value.map((d) => save(d.path)))
        return results.every(Boolean)
    }

    /** Puts the saved file back in the buffer, as one undoable edit. */
    async function revert(path: string): Promise<boolean> {
        const doc = find(path)
        return doc ? doc.revert(() => api.readDocument(doc.path)) : true
    }

    /** After the app wrote a version over the file: the buffer takes it, and it counts as a save. */
    async function restored(path: string): Promise<boolean> {
        const ok = await revert(path)
        onSaved?.(path)
        return ok
    }

    /** After the file moved on disk. The model keeps its uri, so undo and markers stay. */
    function rename(from: string, to: string) {
        const doc = find(from)
        if (!doc || find(to)) return
        doc.path = to
        doc.name = to.split('/').pop()!
    }

    function close(path: string) {
        const i = docs.findIndex((d) => d.path === path)
        if (i === -1) return
        docs[i].model.dispose()
        docs.splice(i, 1)
        // Commits its history now (sc-155); nothing to show if that fails.
        void api.documentClosed().catch(() => undefined)
    }

    function dispose() {
        docs.forEach((d) => d.model.dispose())
        docs.length = 0
    }

    return {
        docs: docs as readonly OpenDocument[],
        find,
        dirty,
        opening,
        openError,
        open,
        rerender,
        preview,
        renderOutOfDate,
        save,
        saveAs,
        saveAll,
        revert,
        restored,
        reload,
        reloadAll,
        keepMine,
        takeTheirs,
        markMissing,
        rename,
        close,
        dispose,
        refreshSchema,
    }
}

function markSettings(
    monaco: typeof Monaco,
    model: Monaco.editor.ITextModel,
    schema: StyleSchema | null,
) {
    monaco.editor.setModelMarkers(
        model,
        SETTING_MARKERS,
        frontMatterWarnings(model.getValue(), schema).map(({ line, message }) => {
            const at = Math.min(line, model.getLineCount())
            return {
                severity: monaco.MarkerSeverity.Warning,
                message,
                startLineNumber: at,
                startColumn: 1,
                endLineNumber: at,
                endColumn: model.getLineMaxColumn(at),
            }
        }),
    )
}

function markFrontMatter(monaco: typeof Monaco, model: Monaco.editor.ITextModel) {
    const { error, errorLine } = parseFrontMatter(model.getValue())
    const line = Math.min(errorLine ?? 1, model.getLineCount())
    monaco.editor.setModelMarkers(
        model,
        FRONT_MATTER_MARKERS,
        error
            ? [
                  {
                      severity: monaco.MarkerSeverity.Error,
                      message: t('main.render.renderDocument.settingsBlock', { error }),
                      startLineNumber: line,
                      startColumn: 1,
                      endLineNumber: line,
                      endColumn: model.getLineMaxColumn(line),
                  },
              ]
            : [],
    )
}
