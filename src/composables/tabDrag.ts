// What is being dragged around the tab area: a tab (from a tab or a summary card)
// or a whole group. Shared so the tab area can show its drop zones as soon as a
// drag starts anywhere on the page.
import { ref } from 'vue'
import type { GroupRef } from './tabLayout'
import { formatNumber, t } from '../i18n'

const TAB_DRAG_TYPE = 'application/x-two-weeks-tracker'
const GROUP_DRAG_TYPE = 'application/x-two-weeks-tab-group'

/** Set a frame after dragstart: the drop zones it shows reflow the columns, and
 *  Chromium cancels a drag whose source moves out from under the pointer in dragstart. */
export const dragKind = ref<'tab' | 'group' | null>(null)

let draggingTab: string | null = null
let draggingGroup: GroupRef | null = null
let frame = 0

function begin(kind: 'tab' | 'group') {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => (dragKind.value = kind))
}

/** No text/plain on purpose: a text type would let the drop land in an input. */
export function startTabDrag(event: DragEvent, id: string) {
    draggingTab = id
    draggingGroup = null
    begin('tab')
    if (!event.dataTransfer) return
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData(TAB_DRAG_TYPE, id)
}

export function startGroupDrag(event: DragEvent, group: GroupRef, tabCount: number) {
    draggingGroup = group
    draggingTab = null
    begin('group')
    if (!event.dataTransfer) return
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData(GROUP_DRAG_TYPE, `${group.pane}:${group.group}`)
    setGhost(
        event.dataTransfer,
        t('composables.tabDrag.tabs', { count: formatNumber(tabCount) }, tabCount),
    )
}

/** Also called on drop: a dragged tab that moves groups is unmounted before its dragend. */
export function endDrag() {
    cancelAnimationFrame(frame)
    draggingTab = null
    draggingGroup = null
    dragKind.value = null
}

/** The tab being dropped, read before endDrag clears it. */
export function draggedTabId(): string | null {
    return draggingTab
}

export function draggedGroup(): GroupRef | null {
    return draggingGroup
}

/** For dragover: accepts the drop when it is one of ours. */
export function acceptTabDrag(event: DragEvent): boolean {
    return accept(event, draggingTab !== null)
}

export function acceptGroupDrag(event: DragEvent): boolean {
    return accept(event, draggingGroup !== null)
}

export function acceptAnyDrag(event: DragEvent): boolean {
    return accept(event, draggingTab !== null || draggingGroup !== null)
}

function accept(event: DragEvent, ours: boolean): boolean {
    if (!ours) return false
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
    return true
}

/** A pill under the pointer instead of the browser's snapshot of the handle. It has
 *  to be in the document when setDragImage reads it, then can go. */
function setGhost(dataTransfer: DataTransfer, text: string) {
    const ghost = document.createElement('div')
    ghost.textContent = text
    Object.assign(ghost.style, {
        position: 'fixed',
        top: '-100px',
        left: '0',
        padding: '4px 12px',
        borderRadius: '9999px',
        background: 'var(--color-brand-500)',
        color: 'var(--color-surface)',
        fontSize: '14px',
        whiteSpace: 'nowrap',
    })
    document.body.append(ghost)
    dataTransfer.setDragImage(ghost, 12, 14)
    setTimeout(() => ghost.remove())
}
