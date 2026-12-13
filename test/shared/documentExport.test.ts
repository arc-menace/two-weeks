// An exported PDF's default name (sc-259).
import { describe, expect, it } from 'vitest'
import { exportFileName } from '../../src/shared/documentExport'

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
