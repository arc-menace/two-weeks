// Pulling one change from a template into a copy of it (sc-157).
import { describe, expect, it } from 'vitest'
import {
    applyHunk,
    comparableText,
    parseForkedFrom,
    type TemplateHunk,
} from '../../src/shared/templateChanges'

const OID = 'a'.repeat(40)

const hunk: TemplateHunk = {
    oldStart: 2,
    oldLines: 3,
    newStart: 2,
    newLines: 3,
    lines: [' ## Skills', '-- Typo here', '+- Typo fixed', ' - Go'],
}

describe('applying a hunk', () => {
    it('changes only the matching lines when they are still there', () => {
        const text = '# Jane\n## Skills\n- Typo here\n- Go\n\nMy own text\n'
        const result = applyHunk(text, hunk)
        expect(result).toEqual({
            text: '# Jane\n## Skills\n- Typo fixed\n- Go\n\nMy own text\n',
            matched: true,
            line: 2,
        })
    })

    it('picks the match nearest the line the hunk was at', () => {
        const text = '## Skills\n- Typo here\n- Go\n\n## Skills\n- Typo here\n- Go\n'
        expect(applyHunk(text, { ...hunk, oldStart: 5 }).text).toBe(
            '## Skills\n- Typo here\n- Go\n\n## Skills\n- Typo fixed\n- Go\n',
        )
    })

    it('inserts the added lines for the user to place when the old ones are gone', () => {
        const text = '# Jane\n## Abilities\n- Rust\n'
        expect(applyHunk(text, hunk)).toEqual({
            text: '# Jane\n- Typo fixed\n## Abilities\n- Rust\n',
            matched: false,
            line: 2,
        })
    })

    it('keeps CRLF line endings', () => {
        expect(applyHunk('## Skills\r\n- Typo here\r\n- Go\r\n', hunk).text).toBe(
            '## Skills\r\n- Typo fixed\r\n- Go\r\n',
        )
    })
})

describe('applying a hunk to a copy with its own settings', () => {
    const template =
        '---\nid: t1\ntemplate: true\ntemplate-name: Basic\nkind: resume\n---\n\n# Name\nOld line\n'
    const copy = `---\nid: c1\nkind: resume\nforkedFrom: t1@${OID}\n---\n\n# Jane\nOld line\n`

    it('leaves the template-only keys out of what the diff compares', () => {
        expect(comparableText(template)).toBe('---\nkind: resume\n---\n\n# Name\nOld line\n')
    })

    it('matches a change near the top and keeps the copy settings', () => {
        // The diff of comparableText: line 4 is the blank line after the block.
        const top: TemplateHunk = {
            oldStart: 3,
            oldLines: 3,
            newStart: 3,
            newLines: 3,
            lines: [' ---', ' ', '-# Name', '+# Full name'],
        }
        const result = applyHunk(
            `---\nid: c1\nkind: resume\nforkedFrom: t1@${OID}\n---\n\n# Name\nOld line\n`,
            top,
        )
        expect(result.matched).toBe(true)
        expect(result.text).toBe(
            `---\nid: c1\nkind: resume\nforkedFrom: t1@${OID}\n---\n\n# Full name\nOld line\n`,
        )
    })

    it('puts unmatched lines below the settings block, never above it', () => {
        const body: TemplateHunk = {
            oldStart: 1,
            oldLines: 2,
            newStart: 1,
            newLines: 2,
            lines: ['-gone', '-also gone', '+New line'],
        }
        const result = applyHunk(copy, body)
        expect(result.matched).toBe(false)
        expect(result.text.startsWith(copy.split('\n\n')[0]! + '\n')).toBe(true)
        expect(result.text).toContain('---\nNew line\n')
    })
})

describe('forkedFrom', () => {
    it('reads the template id and commit, or the id alone', () => {
        expect(parseForkedFrom(`t1@${OID}`)).toEqual({ id: 't1', commit: OID })
        expect(parseForkedFrom('t1')).toEqual({ id: 't1', commit: null })
        expect(parseForkedFrom(`t1@nope`)).toEqual({ id: 't1', commit: null })
        expect(parseForkedFrom('')).toBeNull()
        expect(parseForkedFrom(3)).toBeNull()
    })
})
