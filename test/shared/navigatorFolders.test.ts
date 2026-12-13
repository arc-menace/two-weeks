// The navigator folders' tree rules (sc-375), shared by main's checks and the
// renderer's drop targets.
import { describe, expect, it } from 'vitest'
import { tm } from '../../src/i18n'
import {
    documentKey,
    folderDepth,
    folderMoveProblem,
    isWithin,
    MAX_FOLDER_DEPTH,
    readDocumentKeys,
    subtreeHeight,
} from '../../src/shared/navigatorFolders'

type Link = { id: string; parentId: string | null }

/** A straight line of folders f1 > f2 > … > fn. */
function chain(n: number, prefix = 'f'): Link[] {
    return Array.from({ length: n }, (_, i) => ({
        id: `${prefix}${i + 1}`,
        parentId: i === 0 ? null : `${prefix}${i}`,
    }))
}

describe('folderDepth', () => {
    it('is 1 under the top folder and counts each level below', () => {
        const folders = chain(3)
        expect(folderDepth(folders, 'f1')).toBe(1)
        expect(folderDepth(folders, 'f3')).toBe(3)
    })

    it('is 0 for a folder not in the list', () => {
        expect(folderDepth(chain(2), 'nope')).toBe(0)
    })

    it('stops on a loop in the data rather than running forever', () => {
        const loop = [
            { id: 'a', parentId: 'b' },
            { id: 'b', parentId: 'a' },
        ]
        expect(folderDepth(loop, 'a')).toBe(2)
    })
})

describe('isWithin', () => {
    const folders = [...chain(3), { id: 'side', parentId: 'f1' }]

    it('counts the folder itself and everything under it', () => {
        expect(isWithin(folders, 'f1', 'f1')).toBe(true)
        expect(isWithin(folders, 'f3', 'f1')).toBe(true)
        expect(isWithin(folders, 'side', 'f1')).toBe(true)
    })

    it('is false for an ancestor or a sibling branch', () => {
        expect(isWithin(folders, 'f1', 'f3')).toBe(false)
        expect(isWithin(folders, 'side', 'f2')).toBe(false)
    })
})

describe('subtreeHeight', () => {
    it('is 1 for a folder with no subfolders and its deepest branch otherwise', () => {
        const folders = [...chain(3), { id: 'side', parentId: 'f1' }]
        expect(subtreeHeight(folders, 'f3')).toBe(1)
        expect(subtreeHeight(folders, 'f1')).toBe(3)
    })
})

describe('folderMoveProblem', () => {
    it('refuses a folder into itself or a folder inside it', () => {
        const folders = chain(3)
        expect(tm(folderMoveProblem(folders, 'f1', 'f1')!)).toBe("A folder can't go inside itself.")
        expect(tm(folderMoveProblem(folders, 'f1', 'f3')!)).toBe("A folder can't go inside itself.")
    })

    it('allows reaching exactly the deepest level and refuses one past it', () => {
        const deep = chain(MAX_FOLDER_DEPTH - 1)
        const folders = [...deep, { id: 'loose', parentId: null }]
        expect(folderMoveProblem(folders, 'loose', `f${MAX_FOLDER_DEPTH - 1}`)).toBeNull()
        const full = [...chain(MAX_FOLDER_DEPTH), { id: 'loose', parentId: null }]
        expect(tm(folderMoveProblem(full, 'loose', `f${MAX_FOLDER_DEPTH}`)!)).toBe(
            `Folders go at most ${MAX_FOLDER_DEPTH} levels deep.`,
        )
    })

    it("counts the moved folder's own subfolders", () => {
        // A two-level folder under level 9 would reach 11.
        const folders = [...chain(MAX_FOLDER_DEPTH - 1), ...chain(2, 'g')]
        expect(folderMoveProblem(folders, 'g1', `f${MAX_FOLDER_DEPTH - 1}`)).not.toBeNull()
        expect(folderMoveProblem(folders, 'g1', `f${MAX_FOLDER_DEPTH - 2}`)).toBeNull()
    })

    it('always allows the top folder', () => {
        expect(folderMoveProblem(chain(MAX_FOLDER_DEPTH), 'f5', null)).toBeNull()
    })
})

describe('documentKey', () => {
    it('keys by front matter id, else by path', () => {
        expect(documentKey({ id: 'abc', path: 'drafts/A' })).toBe('id:abc')
        expect(documentKey({ id: null, path: 'scans/offer.pdf' })).toBe('path:scans/offer.pdf')
    })
})

describe('readDocumentKeys', () => {
    it('reads a list of keys, dropping duplicates', () => {
        expect(readDocumentKeys(['id:a', 'path:b.md', 'id:a'])).toEqual(['id:a', 'path:b.md'])
        expect(readDocumentKeys([])).toEqual([])
    })

    // The mapper throws on these, since read as empty the folder's next write would save the empty list over it.
    it.each(['"id:a"', '{}', '["id:a", "id:"]', '["other:x"]', '[5]', '[null]', 'null'])(
        'reads %s as null rather than empty',
        (raw) => {
            expect(readDocumentKeys(JSON.parse(raw))).toBeNull()
        },
    )
})
