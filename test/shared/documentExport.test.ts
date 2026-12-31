// An exported PDF's default name (sc-259) and the attached date that tells same-named files apart (sc-821).
import { describe, expect, it } from 'vitest'
import { attachedLabels, exportFileName } from '../../src/shared/documentExport'

describe('the default PDF name', () => {
    it('is name, company and kind', () => {
        expect(exportFileName({ name: 'Jane Doe', company: 'Acme', kind: 'resume' })).toBe(
            'Jane Doe - Acme - Resume.pdf',
        )
        expect(exportFileName({ name: 'Jane Doe', company: 'Acme', kind: 'cover-letter' })).toBe(
            'Jane Doe - Acme - Cover Letter.pdf',
        )
    })

    it('leaves out what is unknown or blank', () => {
        expect(exportFileName({ name: 'Jane Doe', company: '  ', kind: 'resume' })).toBe(
            'Jane Doe - Resume.pdf',
        )
        expect(exportFileName({ name: null, company: 42, kind: 'resume' })).toBe('Resume.pdf')
    })

    it('keeps characters a file system refuses out of the name', () => {
        expect(exportFileName({ name: 'Jane/Doe', company: 'A:B "C"', kind: 'resume' })).toBe(
            'Jane Doe - A B C - Resume.pdf',
        )
        expect(exportFileName({ name: '..hidden', company: null, kind: 'resume' })).toBe(
            'hidden - Resume.pdf',
        )
    })
})

// covers APPS-DOC-19
describe('the attached date', () => {
    const file = (id: string, fileName: string | null, objectCreated: Date) => ({
        id,
        fileName,
        objectCreated,
    })
    const labels = (...files: ReturnType<typeof file>[]) =>
        Object.fromEntries(attachedLabels(files))

    it('shows only on files that share a name', () => {
        expect(
            labels(
                file('a', 'resume.pdf', new Date(2026, 10, 2)),
                file('b', 'resume.pdf', new Date(2026, 10, 3)),
                file('c', 'other.pdf', new Date(2026, 10, 3)),
            ),
        ).toEqual({ a: 'Attached Nov 2, 2026', b: 'Attached Nov 3, 2026' })
    })

    it('has the time on those from the same day only', () => {
        expect(
            labels(
                file('a', 'resume.pdf', new Date(2026, 10, 2, 9, 0)),
                file('b', 'resume.pdf', new Date(2026, 10, 2, 15, 5)),
                file('c', 'resume.pdf', new Date(2026, 10, 3, 15, 5)),
            ),
        ).toEqual({
            a: 'Attached Nov 2, 2026, 9:00 AM',
            b: 'Attached Nov 2, 2026, 3:05 PM',
            c: 'Attached Nov 3, 2026',
        })
    })

    it('is not for resume folder links, which have no file name of their own', () => {
        const day = new Date(2026, 10, 2)
        expect(labels(file('a', null, day), file('b', null, day))).toEqual({})
    })
})
