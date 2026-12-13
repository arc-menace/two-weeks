// Filing the Documents panel's rows into its virtual folders (sc-375): where an item
// may go, the move itself through the folder store, and dragging it there or
// picking it from "Move to…" (sc-432), which share the same rules.
import { ref } from 'vue'
import type { NavigatorFolder } from '../models'
import { navigatorTree, type NavigatorSort, type NavigatorTreeLevel } from './documentNavigator'
import {
    folderMoveProblem,
    type FolderItem,
    type NavigatorFolderSection,
} from '../shared/navigatorFolders'
import { useNavigatorFolderStore } from '../store/navigatorFolders'

/** An item and the top folder it is under; nothing moves between top folders. */
export type MovingItem = { section: NavigatorFolderSection; item: FolderItem }

/** A subfolder, or the top folder itself (null). */
export type DropTarget = { section: NavigatorFolderSection; folderId: string | null }

/** A place "Move to…" lists: a subfolder, or the top folder (null) at depth 0. */
export type MoveTarget = { folder: NavigatorFolder | null; depth: number; current: boolean }

export function useNavigatorMoves(options: {
    foldersOf: (section: NavigatorFolderSection) => readonly NavigatorFolder[]
    /** The panel's order, so "Move to…" lists folders as the tree shows them. */
    sort: () => NavigatorSort
    /** After a move into a subfolder, so the panel can open it. */
    movedInto: (folderId: string) => void
    failed: (err: unknown) => void
}) {
    const store = useNavigatorFolderStore()
    const folderOf = (item: FolderItem) => store.folderOf(item)

    /** Same top folder, not where it already is, and for a folder not into itself or too deep. */
    function canMove({ section, item }: MovingItem, target: DropTarget) {
        if (target.section !== section) return false
        if (folderOf(item) === target.folderId) return false
        if (item.type === 'folder')
            return folderMoveProblem(options.foldersOf(section), item.id, target.folderId) === null
        return true
    }

    function move(item: FolderItem, folderId: string | null) {
        const moving = store.moveItem(item, folderId)
        // The folder it went into opens, so the move is seen to land.
        if (folderId) options.movedInto(folderId)
        void moving.catch(options.failed)
    }

    // A folder the item can't go into has nothing under it that it can, so the walk skips the branch.
    function targets(moving: MovingItem): MoveTarget[] {
        const { section, item } = moving
        const current = folderOf(item)
        const list: MoveTarget[] = [{ folder: null, depth: 0, current: current === null }]
        const tree = navigatorTree(options.foldersOf(section), [], () => null, {
            sort: options.sort(),
            prune: false,
        })
        const walk = (level: NavigatorTreeLevel<never>) => {
            for (const node of level.folders) {
                const id = node.folder.id
                if (id !== current && !canMove(moving, { section, folderId: id })) continue
                list.push({ folder: node.folder, depth: node.depth, current: id === current })
                walk(node)
            }
        }
        walk(tree)
        return list
    }

    return { canMove, move, targets }
}

export type NavigatorMoves = ReturnType<typeof useNavigatorMoves>

/** Marks a drag as one of the tree's own, so a PDF dragged out of the app isn't taken. */
export const NAVIGATOR_DRAG_TYPE = 'application/x-two-weeks-navigator'

const sameTarget = (a: DropTarget | null, b: DropTarget) =>
    a?.section === b.section && a.folderId === b.folderId

export function useNavigatorDrag(moves: NavigatorMoves) {
    const dragging = ref<MovingItem | null>(null)
    const dropTarget = ref<DropTarget | null>(null)

    const isDropTarget = (target: DropTarget) => sameTarget(dropTarget.value, target)

    /** The subfolder of `section` under the pointer, if any. */
    const dropFolderIn = (section: NavigatorFolderSection) =>
        dropTarget.value?.section === section ? dropTarget.value.folderId : null

    const canDrop = (target: DropTarget) =>
        !!dragging.value && moves.canMove(dragging.value, target)

    function start(moving: MovingItem, event: DragEvent) {
        if (!event.dataTransfer) return
        event.dataTransfer.setData(NAVIGATOR_DRAG_TYPE, '1')
        event.dataTransfer.effectAllowed = 'move'
        dragging.value = moving
    }

    function end() {
        dragging.value = null
        dropTarget.value = null
    }

    function over(target: DropTarget, event: DragEvent) {
        if (!dragging.value || !event.dataTransfer?.types.includes(NAVIGATOR_DRAG_TYPE)) return
        // The nearest folder decides; its section behind it never sees the drag.
        event.stopPropagation()
        if (!canDrop(target)) {
            event.dataTransfer.dropEffect = 'none'
            dropTarget.value = null
            return
        }
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        dropTarget.value = target
    }

    function leave(target: DropTarget, event: DragEvent) {
        const into = event.relatedTarget as Node | null
        if ((event.currentTarget as Node | null)?.contains(into)) return
        if (isDropTarget(target)) dropTarget.value = null
    }

    function drop(target: DropTarget, event: DragEvent) {
        const moving = dragging.value
        if (!moving) return
        event.stopPropagation()
        event.preventDefault()
        const ok = canDrop(target)
        end()
        if (ok) moves.move(moving.item, target.folderId)
    }

    /** A drop target's listeners, for `v-on` on the element that takes the drop. */
    const listeners = (target: DropTarget) => ({
        dragover: (event: DragEvent) => over(target, event),
        dragleave: (event: DragEvent) => leave(target, event),
        drop: (event: DragEvent) => drop(target, event),
    })

    return { isDropTarget, dropFolderIn, start, end, over, leave, drop, listeners }
}
