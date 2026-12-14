import type { DocumentKind } from '../shared/documents'
import type { DeletableDbModel } from './modelAbstractions'

/** A resume or cover letter linked to one application. Exactly one of the targets is set. */
export interface ApplicationDocument extends DeletableDbModel {
    kind: DocumentKind
    /** An attached file's original name; main keeps the copy (sc-335). */
    fileName: string | null
    /** Front matter `id` of a document in the resume folder. */
    documentId: string | null
    /** When it was marked sent (sc-259). */
    sentAt: Date | null
    /** The history commit of the sent version, for a document link. */
    sentCommit: string | null
}

/** A resume-folder link; file links come from main's file dialog, never the renderer. */
export interface NewApplicationDocumentLink {
    applicationTrackerId: string
    kind: DocumentKind
    /** Relative to the resume folder. The file gets an `id` if it has none. */
    path: string
}

/** Where a link points right now. */
export interface ApplicationDocumentTarget {
    id: string
    /** The file name, or null when it can't be found. */
    name: string | null
    /** Relative to the resume folder for a document link; the attached copy's absolute path for a file. */
    path: string | null
}

/** A new document for an application, placed and named by the app under `jobs/` (sc-257). */
export interface NewApplicationDocument {
    applicationTrackerId: string
    kind: DocumentKind
    /** The file name; `.md` and a number are added as needed. */
    name: string
    /** A resume-folder document to copy, or null for the default template of `kind`. */
    sourcePath: string | null
    /** Usage only, never saved: "Tailor with AI" makes its resume through this same call. */
    via?: 'tailor'
}
