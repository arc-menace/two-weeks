// What a link points at and back: one first-wins rule for copies sharing an id (sc-407).
import { describe, expect, it } from 'vitest'
import { documentLinks } from '../../../src/composables/documentLinks'
import type { DocumentEntry } from '../../../src/shared/documents'
import { buildApplicationDocument, buildApplicationTracker } from '../helpers/models'

function entry(
    path: string,
    id: string | null,
    type: DocumentEntry['type'] = 'document',
): DocumentEntry {
    return {
        path,
        name: path,
        type,
        id,
        kind: 'resume',
        template: null,
        templateName: null,
        modified: new Date(0),
    }
}

const linkTo = (documentId: string) => buildApplicationDocument({ documentId, fileName: null })

// The target lists first; the copy shares its id, as a folder copied outside the app does.
const target = entry('Resume', 'doc-1')
const copy = entry('Resume copy', 'doc-1')
const entries = [target, copy, entry('Other', 'doc-2')]

describe('entryOf', () => {
    it('resolves a link to the first document with its id', () => {
        expect(documentLinks(entries, []).entryOf(linkTo('doc-1'))).toBe(target)
    })

    it('is null for a file link and for an unknown id', () => {
        const links = documentLinks(entries, [])
        const file = buildApplicationDocument({ documentId: null, fileName: 'resume.pdf' })
        expect(links.entryOf(file)).toBeNull()
        expect(links.entryOf(linkTo('gone'))).toBeNull()
    })
})

describe('trackersOf and trackerOf', () => {
    it('gives the target its applications and the copy none', () => {
        const first = buildApplicationTracker({ documents: [linkTo('doc-1')] })
        const second = buildApplicationTracker({ documents: [linkTo('doc-1'), linkTo('doc-1')] })
        const links = documentLinks(entries, [first, second])
        expect(links.trackersOf('Resume')).toEqual([first, second])
        expect(links.trackersOf('Resume copy')).toEqual([])
        expect(links.trackerOf('Resume copy')).toBeNull()
    })

    it('trackerOf is the first of several, in tracker order', () => {
        const first = buildApplicationTracker({ documents: [linkTo('doc-1')] })
        const second = buildApplicationTracker({ documents: [linkTo('doc-1')] })
        expect(documentLinks(entries, [first, second]).trackerOf('Resume')).toBe(first)
    })

    it('never links a loose markdown file, even one with the id', () => {
        const loose = entry('loose.md', 'doc-1', 'markdown')
        const tracker = buildApplicationTracker({ documents: [linkTo('doc-1')] })
        const links = documentLinks([loose, target], [tracker])
        expect(links.trackerOf('loose.md')).toBeNull()
        expect(links.trackerOf('Resume')).toBe(tracker)
    })
})

describe('link', () => {
    it('finds a link by id with its application', () => {
        const link = linkTo('doc-2')
        const tracker = buildApplicationTracker({ documents: [link] })
        expect(documentLinks(entries, [tracker]).link(link.id)).toEqual({ link, tracker })
    })

    it('is null for an unknown id', () => {
        expect(documentLinks(entries, []).link('nope')).toBeNull()
    })
})
