// The starter cover letter's front matter, which an application fills in, and the folder
// a new application's documents go in: readable and valid on every platform.
import { describe, expect, it } from 'vitest'
import { parseFrontMatter, withFrontMatterEntries } from '../../src/shared/documents'
import {
    applicationDocumentName,
    applicationFolder,
    coverLetterDetails,
    starterContent,
    starterProfile,
} from '../../src/shared/documentStarters'

describe('the starter cover letter', () => {
    const letter = starterContent('cover-letter', 'x', starterProfile(null))

    it('has the recipient and address only as comments', () => {
        const data = parseFrontMatter(letter).data!
        expect(data).not.toHaveProperty('recipient')
        expect(data).not.toHaveProperty('recipient-title')
        expect(data).not.toHaveProperty('address')
        expect(letter).toContain(
            '\n# recipient: Jordan Lee\n# recipient-title: Engineering Manager\n',
        )
        expect(letter).toContain('\nDear Hiring Manager,\n')
        expect(letter).toContain('\n# address:\n#   - 100 Main Street\n#   - City, ST 00000\n')
    })

    it("keeps the comments when an application's details are written in", () => {
        const filled = withFrontMatterEntries(
            letter,
            coverLetterDetails('Acme', 'Engineer', new Date(2026, 9, 27)),
        )!
        expect(parseFrontMatter(filled).data).toMatchObject({
            company: 'Acme',
            'job-title': 'Engineer',
            date: 'October 27, 2026',
        })
        expect(filled).toContain('\n# address:\n#   - 100 Main Street\n')
    })
})

describe('applicationFolder', () => {
    it('puts the folder under jobs by company and job title', () => {
        expect(applicationFolder('Acme', 'Backend Engineer')).toBe('jobs/Acme - Backend Engineer')
        expect(applicationFolder(undefined, 'Backend Engineer')).toBe('jobs/Backend Engineer')
    })

    it('turns characters a file name cannot hold into spaces', () => {
        expect(applicationFolder('A/B: "C"', '../../Engineer.')).toBe('jobs/A B C - .. .. Engineer')
    })

    it('caps the folder name at 120 characters', () => {
        expect(applicationFolder('Acme', 'x'.repeat(300))).toBe(`jobs/Acme - ${'x'.repeat(113)}`)
    })

    it('falls back to "Untitled application" with no company or job title', () => {
        expect(applicationFolder(null, '  ')).toBe('jobs/Untitled application')
    })
})

describe('applicationDocumentName', () => {
    it('names a document after its application', () => {
        const listing = { company: { name: 'CVS' }, jobTitle: 'Developer' }
        expect(applicationDocumentName('resume', listing)).toBe('CVS - Developer - Resume')
        expect(applicationDocumentName('cover-letter', listing)).toBe(
            'CVS - Developer - Cover Letter',
        )
    })

    it('is the kind name alone with no application or nothing to name it by', () => {
        expect(applicationDocumentName('resume', null)).toBe('Resume')
        expect(applicationDocumentName('resume', { company: null, jobTitle: ' ' })).toBe('Resume')
    })
})
