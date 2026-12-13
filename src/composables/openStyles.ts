// The Style tabs' open look files (sc-318): one Monaco model per document whose
// style.typ or pandoc-template.typ is open, on the same file buffer as
// openDocuments.ts. Keyed by the document's folder.
import { computed, markRaw, reactive, ref } from 'vue'
import type { DocumentStyle } from '../shared/documents'
import { ipcErrorMessage } from './ipcError'
import { createBuffer, type Disk, type FileBuffer } from './fileBuffer'
import { TYPST_LANGUAGE } from './typstLanguage'
import { t } from '../i18n'

/** A Style tab shows the settings form (the default, sc-319) or the file. */
export type StyleMode = 'form' | 'file'

export type StylesApi = Pick<Window['api'], 'readDocumentStyle' | 'writeDocumentStyle'>

export type OpenStylesOptions = {
    /** After a write, so the document's PDF re-renders with the new look. */
    onSaved?: (path: string) => void
}

export type OpenStyle = FileBuffer & {
    /** The document's folder. */
    path: string
    /** The file the buffer holds, which lags the folder's until the buffer takes its file. */
    name: DocumentStyle['name']
    /** The file the folder holds, as last read; another kind under edits is `otherFileConflict` (sc-388). */
    diskName: DocumentStyle['name']
}

/** Why a save of edits made for a replaced file is refused (sc-388). */
export const replacedMessage = (style: Pick<OpenStyle, 'name' | 'diskName'>) =>
    t('composables.openStyles.replaced', { name: style.name, diskName: style.diskName })

export function useOpenStyles(api: StylesApi = window.api, { onSaved }: OpenStylesOptions = {}) {
    const styles = reactive<OpenStyle[]>([])
    const openError = ref<string | null>(null)

    const dirty = computed(() => styles.filter((s) => s.dirty))
    const find = (path: string) => styles.find((s) => s.path === path)

    /** False when the read failed; the error is in `openError`. */
    async function open(path: string): Promise<boolean> {
        openError.value = null
        if (find(path)) return true
        try {
            const [{ monaco }, file] = await Promise.all([
                import('./monaco'),
                api.readDocumentStyle(path),
            ])
            if (find(path)) return true
            const uri = monaco.Uri.from({ scheme: 'two-weeks-style', path: `/${path}` })
            monaco.editor.getModel(uri)?.dispose()
            const model = markRaw(monaco.editor.createModel(file.content, TYPST_LANGUAGE, uri))
            styles.push(
                createBuffer(model, file.content, { path, name: file.name, diskName: file.name }),
            )
            return true
        } catch (err) {
            openError.value = ipcErrorMessage(err)
            return false
        }
    }

    /** False when the write failed; the error is on the style. */
    async function save(path: string): Promise<boolean> {
        const style = find(path)
        if (!style) return true
        // A clean buffer skips the write, leaving nothing new to render or list.
        let wrote = false
        const write = async (text: string) => {
            // The edits are the old kind's text, which the new file can't take.
            if (style.otherFileConflict) throw new Error(replacedMessage(style))
            const file = await api.writeDocumentStyle(style.path, text)
            style.name = file.name
            style.diskName = file.name
            wrote = true
            return file
        }
        const ok = await style.save(write)
        if (ok && wrote) onSaved?.(style.path)
        return ok
    }

    /** The file as the buffer sees it: a switch of file (a convert or replace) is another file. */
    const disk = (style: OpenStyle, file: DocumentStyle): Disk => ({
        content: file.content,
        otherFile: file.name !== style.name,
    })

    /** The tab takes the folder's file name only once the buffer holds that file. */
    function followDisk(style: OpenStyle, file: DocumentStyle) {
        style.diskName = file.name
        if (!style.otherFileConflict) style.name = file.name
    }

    /** Another program changed the file: a clean buffer takes the new text, a dirty one holds it in
     *  `conflict`. Rejects, leaving the buffer as it was, when the file can't be read. */
    async function reload(path: string) {
        const style = find(path)
        if (!style) return
        const file = await api.readDocumentStyle(path)
        if (style.model.isDisposed()) return
        style.changedOutside(disk(style, file))
        followDisk(style, file)
    }

    async function reloadAll() {
        // One locked mid-write or gone is left; the next event says which.
        await Promise.all(styles.map((s) => reload(s.path).catch(() => undefined)))
    }

    /** Puts the saved file back in the buffer, after the app itself replaced it. */
    async function revert(path: string): Promise<boolean> {
        const style = find(path)
        if (!style) return true
        const reading = api.readDocumentStyle(path)
        const ok = await style.revert(async () => disk(style, await reading))
        if (ok) followDisk(style, await reading)
        return ok
    }

    /** Not for a file of another kind, whose conflict can only be taken (sc-388). */
    function keepMine(path: string) {
        find(path)?.keepMine()
    }

    function takeTheirs(path: string) {
        const style = find(path)
        if (!style) return
        style.takeTheirs()
        style.name = style.diskName
    }

    function rename(from: string, to: string) {
        const style = find(from)
        if (style && !find(to)) style.path = to
    }

    function close(path: string) {
        const i = styles.findIndex((s) => s.path === path)
        if (i === -1) return
        styles[i].model.dispose()
        styles.splice(i, 1)
    }

    function dispose() {
        styles.forEach((s) => s.model.dispose())
        styles.length = 0
    }

    return {
        styles: styles as readonly OpenStyle[],
        find,
        dirty,
        openError,
        open,
        save,
        reload,
        reloadAll,
        revert,
        keepMine,
        takeTheirs,
        rename,
        close,
        dispose,
    }
}
