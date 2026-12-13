// Getting a document's PDF out of the app (sc-259). Exports and "Mark as sent"
// use the saved file, so unsaved edits are saved first or the action waits; a
// drag can't stop to ask, so it uses the saved version and says so.

/** What the save prompt needs of the open documents. */
export type SavedFirstDocuments = {
    find: (path: string) => { name: string; dirty: boolean } | undefined
    save: (path: string) => Promise<boolean>
}

/**
 * Runs `action` once the document at `path` has no unsaved edits, asking
 * `confirmSave` to save them first. Null when the user declined or the save failed.
 */
export async function withSavedDocument<T>(
    path: string,
    documents: SavedFirstDocuments,
    confirmSave: (name: string) => Promise<boolean>,
    action: () => Promise<T>,
): Promise<T | null> {
    const doc = documents.find(path)
    if (doc?.dirty) {
        if (!(await confirmSave(doc.name))) return null
        if (!(await documents.save(path))) return null
    }
    return action()
}

export type PdfDragApi = Pick<Window['api'], 'preparePdfDrag' | 'startPdfDrag'>

/**
 * A drag of the document's saved PDF. `prepare` (on each hover or focus) has
 * main write the named copy, so it follows saves; `start` (on dragstart) waits
 * for the latest, then hands it to Electron's drag.
 */
export function pdfDrag(api: PdfDragApi, path: () => string, trackerId: () => string | null) {
    let ready: Promise<string> | null = null

    function prepare() {
        const request = api.preparePdfDrag(path(), trackerId())
        ready = request
        request.catch(() => {
            if (ready === request) ready = null
        })
        return request
    }

    async function start(event: DragEvent) {
        // Electron's own drag replaces the page's.
        event.preventDefault()
        await (ready ?? prepare())
        await api.startPdfDrag(path(), trackerId())
    }

    return { prepare, start }
}
