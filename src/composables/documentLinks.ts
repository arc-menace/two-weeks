// What an application's document link points at, and back (sc-407): one place for
// the first-wins rule main resolves by, so the navigator, Resume Checks, Save PDF
// and the delete prompt agree on which copy is linked. Pure; the store feeds it.
import type { ApplicationDocument, ApplicationTracker } from '../models'
import { documentsById, type DocumentEntry } from '../shared/documents'

export type DocumentLinks = {
    /** The folder document a link points at; null for a file link or a missing document. */
    entryOf(link: ApplicationDocument): DocumentEntry | null
    /** The applications linking the document at `path`, in tracker order. */
    trackersOf(path: string): ApplicationTracker[]
    /** The first of `trackersOf`. */
    trackerOf(path: string): ApplicationTracker | null
    /** A link by its id, with its application. */
    link(linkId: string): { link: ApplicationDocument; tracker: ApplicationTracker } | null
}

export function documentLinks(
    entries: readonly DocumentEntry[],
    trackers: readonly ApplicationTracker[],
): DocumentLinks {
    const byId = documentsById(entries)
    const entryOf = (link: ApplicationDocument) =>
        (link.documentId && byId.get(link.documentId)) || null
    const byPath = new Map<string, ApplicationTracker[]>()
    const byLinkId = new Map<string, { link: ApplicationDocument; tracker: ApplicationTracker }>()
    for (const tracker of trackers)
        for (const link of tracker.documents) {
            byLinkId.set(link.id, { link, tracker })
            const path = entryOf(link)?.path
            if (!path) continue
            const linked = byPath.get(path) ?? []
            // Two links from one application to the same document still count it once.
            if (!linked.includes(tracker)) byPath.set(path, [...linked, tracker])
        }
    return {
        entryOf,
        trackersOf: (path) => byPath.get(path) ?? [],
        trackerOf: (path) => byPath.get(path)?.[0] ?? null,
        link: (linkId) => byLinkId.get(linkId) ?? null,
    }
}
