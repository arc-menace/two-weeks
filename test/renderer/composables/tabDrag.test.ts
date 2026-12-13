// Dragging in the tab area: what a drag records and carries, when the drop zones
// show, and which drops each target accepts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    acceptAnyDrag,
    acceptGroupDrag,
    acceptTabDrag,
    draggedGroup,
    draggedTabId,
    dragKind,
    endDrag,
    startGroupDrag,
    startTabDrag,
} from '../../../src/composables/tabDrag'
import type { GroupRef } from '../../../src/composables/tabLayout'

const TAB_TYPE = 'application/x-two-weeks-tracker'
const GROUP_TYPE = 'application/x-two-weeks-tab-group'

// jsdom has no DataTransfer or DragEvent, so the drag reads and writes a stand-in
function dragEvent(withData = true) {
    const data = new Map<string, string>()
    const preventDefault = vi.fn()
    const dataTransfer = {
        effectAllowed: 'none',
        dropEffect: 'none',
        types: [] as string[],
        setData: vi.fn((type: string, value: string) => void data.set(type, value)),
        setDragImage: vi.fn(),
    }
    const event = {
        dataTransfer: withData ? dataTransfer : null,
        preventDefault,
    } as unknown as DragEvent
    return { event, dataTransfer, data, preventDefault }
}

const group: GroupRef = { pane: 1, group: 2 }

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout'] })
})

afterEach(() => {
    endDrag()
    vi.useRealTimers()
    document.body.innerHTML = ''
})

describe('starting a tab drag', () => {
    it('carries the id as a move, with no text type', () => {
        const { event, dataTransfer, data } = dragEvent()
        startTabDrag(event, 'tracker-1')
        expect(dataTransfer.effectAllowed).toBe('move')
        expect([...data]).toEqual([[TAB_TYPE, 'tracker-1']])
        expect(draggedTabId()).toBe('tracker-1')
        expect(draggedGroup()).toBeNull()
    })

    it('shows the drop zones a frame later, not during dragstart', () => {
        startTabDrag(dragEvent().event, 'tracker-1')
        expect(dragKind.value).toBeNull()
        vi.advanceTimersToNextFrame()
        expect(dragKind.value).toBe('tab')
    })

    it('still records the tab when the event has no data transfer', () => {
        startTabDrag(dragEvent(false).event, 'tracker-1')
        expect(draggedTabId()).toBe('tracker-1')
    })
})

describe('starting a group drag', () => {
    it('carries the pane and group as a move', () => {
        const { event, dataTransfer, data } = dragEvent()
        startGroupDrag(event, group, 3)
        expect(dataTransfer.effectAllowed).toBe('move')
        expect([...data]).toEqual([[GROUP_TYPE, '1:2']])
        expect(draggedGroup()).toEqual(group)
        expect(draggedTabId()).toBeNull()
        vi.advanceTimersToNextFrame()
        expect(dragKind.value).toBe('group')
    })

    it.each([
        [1, '1 tab'],
        [3, '3 tabs'],
    ])('drags a pill reading the count of %i tabs, removed afterwards', (count, text) => {
        const { event, dataTransfer } = dragEvent()
        startGroupDrag(event, group, count)
        const ghost = dataTransfer.setDragImage.mock.calls[0]?.[0] as HTMLElement
        expect(ghost.textContent).toBe(text)
        expect(ghost.isConnected).toBe(true)
        vi.runAllTimers()
        expect(ghost.isConnected).toBe(false)
    })

    it('replaces a tab drag that was in progress', () => {
        startTabDrag(dragEvent().event, 'tracker-1')
        startGroupDrag(dragEvent().event, group, 2)
        expect(draggedTabId()).toBeNull()
        startTabDrag(dragEvent().event, 'tracker-2')
        expect(draggedGroup()).toBeNull()
    })
})

describe('ending a drag', () => {
    it('clears what was dragged and hides the drop zones', () => {
        startTabDrag(dragEvent().event, 'tracker-1')
        vi.advanceTimersToNextFrame()
        endDrag()
        expect(draggedTabId()).toBeNull()
        expect(draggedGroup()).toBeNull()
        expect(dragKind.value).toBeNull()
    })

    it('stops a drag that ends before its frame from showing the drop zones', () => {
        startTabDrag(dragEvent().event, 'tracker-1')
        endDrag()
        vi.advanceTimersToNextFrame()
        expect(dragKind.value).toBeNull()
    })
})

describe('accepting a drop', () => {
    it('refuses everything with no drag of ours, leaving the browser default', () => {
        for (const accept of [acceptTabDrag, acceptGroupDrag, acceptAnyDrag]) {
            const { event, dataTransfer, preventDefault } = dragEvent()
            expect(accept(event)).toBe(false)
            expect(preventDefault).not.toHaveBeenCalled()
            expect(dataTransfer.dropEffect).toBe('none')
        }
    })

    it('takes a tab where tabs or anything go, as a move', () => {
        startTabDrag(dragEvent().event, 'tracker-1')
        for (const accept of [acceptTabDrag, acceptAnyDrag]) {
            const { event, dataTransfer, preventDefault } = dragEvent()
            expect(accept(event)).toBe(true)
            expect(preventDefault).toHaveBeenCalled()
            expect(dataTransfer.dropEffect).toBe('move')
        }
        expect(acceptGroupDrag(dragEvent().event)).toBe(false)
    })

    it('takes a group where groups or anything go', () => {
        startGroupDrag(dragEvent().event, group, 2)
        expect(acceptGroupDrag(dragEvent().event)).toBe(true)
        expect(acceptAnyDrag(dragEvent().event)).toBe(true)
        expect(acceptTabDrag(dragEvent().event)).toBe(false)
    })

    it('accepts without a data transfer', () => {
        startTabDrag(dragEvent().event, 'tracker-1')
        expect(acceptTabDrag(dragEvent(false).event)).toBe(true)
    })
})
