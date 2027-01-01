// NavigatorFolderTree's drag and controller shapes, in a .ts file since typed lint can't read types from a .vue.
import type { NavigatorFolder } from '../../models'
import type { FolderItem } from '../../shared/navigatorFolders'

/** What the tree reads and calls back for one top folder; the state fields may be getters. */
export type FolderTreeController<T> = {
    keyOf: (item: T) => string
    isCollapsed: (folderId: string) => boolean
    setCollapsed: (folderId: string, collapsed: boolean) => void
    renamingId: string | null
    dropTargetId: string | null
    disabled: boolean
    /** Set while the user opens or closes something, so it moves. */
    animate: boolean
    add: (folder: NavigatorFolder, event: MouseEvent) => void
    menu: (folder: NavigatorFolder, event: MouseEvent) => void
    rename: (folder: NavigatorFolder, name: string) => void
    cancelRename: () => void
    dragStart: (item: FolderItem, event: DragEvent) => void
    dragEnd: () => void
    dragOver: (folderId: string, event: DragEvent) => void
    dragLeave: (folderId: string, event: DragEvent) => void
    drop: (folderId: string, event: DragEvent) => void
}
