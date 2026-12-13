// Filing the Documents panel's rows into folders (sc-433): which targets take an
// item, what a move calls, and how a drag picks its target and lands.
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
    NAVIGATOR_DRAG_TYPE,
    useNavigatorDrag,
    useNavigatorMoves,
    type MovingItem,
} from '../../../src/composables/navigatorMoves'
import type { NavigatorSort } from '../../../src/composables/documentNavigator'
import type { NavigatorFolder } from '../../../src/models'
import { MAX_FOLDER_DEPTH, type DocumentKey } from '../../../src/shared/navigatorFolders'
import { useNavigatorFolderStore } from '../../../src/store/navigatorFolders'
import { fakeApi, type FakeApi } from '../helpers/api'
import { seedApplicationTrackers } from '../helpers/applications'
import { buildApplicationTracker } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

function folder(id: string, overrides: Partial<NavigatorFolder> = {}): NavigatorFolder {
    return {
        id,
        objectCreated: new Date(2026, 0, 1),
        objectUpdated: null,
        objectDeleted: null,
        section: 'other',
        jobSearchId: null,
        parentId: null,
        name: id,
        color: null,
        documents: [],
        ...overrides,
    }
}

let api: FakeApi
let movedInto: ReturnType<typeof vi.fn<(id: string) => void>>
/** The folder each document is filed in; documents not listed are at the top. */
let documentFolders: Record<string, string>
let sort: NavigatorSort

beforeEach(() => {
    api = fakeApi()
    api.getAllNavigatorFolders.mockResolvedValue([])
    movedInto = vi.fn()
    documentFolders = {}
    sort = 'name-asc'
})

function setup(folders: NavigatorFolder[]) {
    // Files each document in documentFolders into its folder, as main stores it.
    useNavigatorFolderStore().folders = folders.map((f) => ({
        ...f,
        documents: Object.keys(documentFolders).filter(
            (k) => documentFolders[k] === f.id,
        ) as DocumentKey[],
    }))
    const moves = useNavigatorMoves({
        foldersOf: (section) => folders.filter((f) => f.section === section),
        sort: () => sort,
        movedInto,
        failed: () => {},
    })
    return { moves, drag: useNavigatorDrag(moves) }
}

const doc = (key: `id:${string}`): MovingItem => ({
    section: 'other',
    item: { type: 'document', key },
})
const sub = (id: string): MovingItem => ({ section: 'other', item: { type: 'folder', id } })

describe('which targets take an item', () => {
    it('takes a subfolder or the top folder of its own section, but not where it already is', () => {
        documentFolders['id:d'] = 'a'
        const { moves } = setup([folder('a'), folder('b')])
        expect(moves.canMove(doc('id:d'), { section: 'other', folderId: 'b' })).toBe(true)
        expect(moves.canMove(doc('id:d'), { section: 'other', folderId: null })).toBe(true)
        expect(moves.canMove(doc('id:d'), { section: 'other', folderId: 'a' })).toBe(false)
        expect(moves.canMove(doc('id:d'), { section: 'applications', folderId: null })).toBe(false)
    })

    it("reads an application's folder from the tracker", () => {
        seedApplicationTrackers([buildApplicationTracker({ id: 't', folderId: 'a' })])
        const { moves } = setup([folder('a', { section: 'applications' })])
        const moving: MovingItem = {
            section: 'applications',
            item: { type: 'application', id: 't' },
        }
        expect(moves.canMove(moving, { section: 'applications', folderId: 'a' })).toBe(false)
        expect(moves.canMove(moving, { section: 'applications', folderId: null })).toBe(true)
    })

    it('keeps a folder out of itself and the folders inside it', () => {
        const { moves } = setup([folder('a'), folder('b', { parentId: 'a' }), folder('c')])
        expect(moves.canMove(sub('a'), { section: 'other', folderId: 'a' })).toBe(false)
        expect(moves.canMove(sub('a'), { section: 'other', folderId: 'b' })).toBe(false)
        expect(moves.canMove(sub('a'), { section: 'other', folderId: 'c' })).toBe(true)
    })

    it('keeps a folder from going deeper than the limit', () => {
        const chain = Array.from({ length: MAX_FOLDER_DEPTH }, (_, i) =>
            folder(`L${i + 1}`, { parentId: i ? `L${i}` : null }),
        )
        const { moves } = setup([...chain, folder('x')])
        const deepest = `L${MAX_FOLDER_DEPTH}`
        expect(moves.canMove(sub('x'), { section: 'other', folderId: deepest })).toBe(false)
        expect(
            moves.canMove(sub('x'), { section: 'other', folderId: `L${MAX_FOLDER_DEPTH - 1}` }),
        ).toBe(true)
    })
})

describe('what "Move to…" lists (sc-432)', () => {
    /** Each target as `<depth>:<id>`, the top folder as `top`, `*` marking the current one. */
    const listed = (moves: ReturnType<typeof setup>['moves'], moving: MovingItem) =>
        moves
            .targets(moving)
            .map((t) => `${t.depth}:${t.folder?.id ?? 'top'}${t.current ? '*' : ''}`)

    it('lists the top folder, then every subfolder in tree order, marking where it is', () => {
        documentFolders['id:d'] = 'b'
        const { moves } = setup([
            folder('b'),
            folder('a'),
            folder('a2', { parentId: 'a' }),
            folder('apps', { section: 'applications' }),
        ])
        expect(listed(moves, doc('id:d'))).toEqual(['0:top', '1:a', '2:a2', '1:b*'])
    })

    it('follows the panel when it sorts names Z–A', () => {
        sort = 'name-desc'
        const { moves } = setup([folder('a'), folder('b')])
        expect(listed(moves, doc('id:d'))).toEqual(['0:top*', '1:b', '1:a'])
    })

    it("leaves out a folder's own subtree and anywhere it would go too deep", () => {
        const chain = Array.from({ length: MAX_FOLDER_DEPTH }, (_, i) =>
            folder(`L${i + 1}`, { parentId: i ? `L${i}` : null }),
        )
        const { moves } = setup([
            ...chain,
            folder('x'),
            folder('x1', { parentId: 'x' }),
            folder('y', { parentId: 'x' }),
        ])
        // x is two levels tall, so it fits under L8 at most.
        expect(listed(moves, sub('x'))).toEqual([
            '0:top*',
            ...chain.slice(0, MAX_FOLDER_DEPTH - 2).map((f, i) => `${i + 1}:${f.id}`),
        ])
        expect(listed(moves, sub('y'))).toContain('1:x*')
        expect(listed(moves, sub('y'))).toContain('2:x1')
    })
})

describe('a move', () => {
    it('goes through the folder store and opens the subfolder it went into', async () => {
        const { moves } = setup([folder('a')])
        moves.move({ type: 'document', key: 'id:d' }, 'a')
        await flushPromises()
        expect(api.moveDocumentToFolder).toHaveBeenCalledWith('id:d', 'a')
        expect(movedInto).toHaveBeenCalledWith('a')
    })

    it('opens nothing when it goes to the top folder', async () => {
        const { moves } = setup([folder('a', { parentId: null }), folder('b', { parentId: 'a' })])
        moves.move({ type: 'folder', id: 'b' }, null)
        await flushPromises()
        expect(api.moveNavigatorFolder).toHaveBeenCalledWith('b', null)
        expect(movedInto).not.toHaveBeenCalled()
    })
})

/** A drag event with the parts the handlers read. */
function dragEvent(types: string[] = [NAVIGATOR_DRAG_TYPE], extra: Partial<DragEvent> = {}) {
    return spied(types, extra).event
}

/** The same, with its spies apart, since the handlers call them off the event. */
function spied(types: string[] = [NAVIGATOR_DRAG_TYPE], extra: Partial<DragEvent> = {}) {
    const preventDefault = vi.fn()
    const stopPropagation = vi.fn()
    const event = {
        dataTransfer: { types, setData: vi.fn(), dropEffect: 'none', effectAllowed: 'none' },
        preventDefault,
        stopPropagation,
        relatedTarget: null,
        currentTarget: null,
        ...extra,
    } as unknown as DragEvent
    return { event, preventDefault, stopPropagation }
}

describe('dragging', () => {
    it('marks a target that takes the drop and lets the drop through', () => {
        const { drag } = setup([folder('a')])
        drag.start(doc('id:d'), dragEvent())
        const { event, preventDefault } = spied()
        drag.over({ section: 'other', folderId: 'a' }, event)
        expect(preventDefault).toHaveBeenCalled()
        expect(event.dataTransfer?.dropEffect).toBe('move')
        expect(drag.isDropTarget({ section: 'other', folderId: 'a' })).toBe(true)
        expect(drag.dropFolderIn('other')).toBe('a')
        expect(drag.dropFolderIn('applications')).toBeNull()
    })

    it("refuses a target that doesn't take it", () => {
        documentFolders['id:d'] = 'a'
        const { drag } = setup([folder('a')])
        drag.start(doc('id:d'), dragEvent())
        const { event, preventDefault } = spied()
        drag.over({ section: 'other', folderId: 'a' }, event)
        expect(preventDefault).not.toHaveBeenCalled()
        expect(event.dataTransfer?.dropEffect).toBe('none')
        expect(drag.dropFolderIn('other')).toBeNull()
    })

    it('ignores a drag from outside the tree, like a file from the desktop', () => {
        const { drag } = setup([folder('a')])
        const { event, stopPropagation } = spied(['Files'])
        drag.over({ section: 'other', folderId: 'a' }, event)
        expect(stopPropagation).not.toHaveBeenCalled()
        expect(drag.dropFolderIn('other')).toBeNull()
    })

    it('keeps the target while the pointer moves onto a row inside it', () => {
        const { drag } = setup([folder('a')])
        drag.start(doc('id:d'), dragEvent())
        drag.over({ section: 'other', folderId: 'a' }, dragEvent())
        const inner = document.createElement('span')
        const outer = document.createElement('div')
        outer.append(inner)
        drag.leave(
            { section: 'other', folderId: 'a' },
            dragEvent(undefined, { relatedTarget: inner, currentTarget: outer }),
        )
        expect(drag.dropFolderIn('other')).toBe('a')
        drag.leave({ section: 'other', folderId: 'a' }, dragEvent())
        expect(drag.dropFolderIn('other')).toBeNull()
    })

    it('moves the item on a drop and ends the drag', async () => {
        const { drag } = setup([folder('a')])
        drag.start(doc('id:d'), dragEvent())
        drag.over({ section: 'other', folderId: 'a' }, dragEvent())
        drag.drop({ section: 'other', folderId: 'a' }, dragEvent())
        await flushPromises()
        expect(api.moveDocumentToFolder).toHaveBeenCalledWith('id:d', 'a')
        expect(drag.dropFolderIn('other')).toBeNull()
    })

    it('moves nothing on a drop where it already is', async () => {
        documentFolders['id:d'] = 'a'
        const { drag } = setup([folder('a')])
        drag.start(doc('id:d'), dragEvent())
        drag.drop({ section: 'other', folderId: 'a' }, dragEvent())
        await flushPromises()
        expect(api.moveDocumentToFolder).not.toHaveBeenCalled()
    })
})
