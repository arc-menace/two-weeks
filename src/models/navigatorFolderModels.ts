import type { DocumentKey, NavigatorFolderSection } from '../shared/navigatorFolders'
import type { DeletableDbModel, NewDeletableDbModel } from './modelAbstractions'

/** A virtual folder in the resume page's navigator (sc-375). */
export interface NavigatorFolder extends DeletableDbModel {
    section: NavigatorFolderSection
    /** The search an applications folder belongs to; null for other documents. */
    jobSearchId: string | null
    /** Null directly under the section's top folder. */
    parentId: string | null
    name: string
    /** `#rrggbb`, or null for the default. */
    color: string | null
    /** Other documents in it; applications name their folder themselves. */
    documents: DocumentKey[]
}

export type NewNavigatorFolder = Omit<NewDeletableDbModel<NavigatorFolder>, 'color' | 'documents'> &
    Partial<Pick<NavigatorFolder, 'color'>>

/** What a delete moved up to the parent, so its undo can put it back. */
export type DeletedFolderContents = {
    folderIds: string[]
    trackerIds: string[]
    documents: DocumentKey[]
}
