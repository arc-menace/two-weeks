// The hunk rules behind reviewing the AI chat's edits (sc-291): a hunk taken or dropped
// changes only its own lines, and a proposal moved onto a buffer the user changed keeps
// the edits clear of that change and flags the ones that meet it.
import { describe, expect, it } from 'vitest'
import {
    acceptHunk,
    hunkFits,
    hunkOfLineChange,
    isStale,
    lineHunks,
    overlaps,
    rebase,
    rejectHunk,
    staleAfterReject,
    withoutStale,
} from '../../../src/composables/editProposal'

const BUFFER = [
    '# Ada',
    'intro',
    '## Work',
    '- built tools',
    '- led a team',
    '## School',
    'BSc',
].join('\n')
// Two edits apart: the intro and the second bullet.
const PROPOSAL = BUFFER.replace('intro', 'A sharper intro').replace(
    '- led a team',
    '- led a team of five',
)

describe('lineHunks', () => {
    it('finds each changed region, with the lines on both sides', () => {
        expect(lineHunks(BUFFER, PROPOSAL)).toEqual([
            { from: { start: 1, end: 2 }, to: { start: 1, end: 2 } },
            { from: { start: 4, end: 5 }, to: { start: 4, end: 5 } },
        ])
    })

    it('gives an insertion an empty buffer side and a deletion an empty proposal side', () => {
        expect(lineHunks('a\nc', 'a\nb\nc')).toEqual([
            { from: { start: 1, end: 1 }, to: { start: 1, end: 2 } },
        ])
        expect(lineHunks('a\nb\nc', 'a\nc')).toEqual([
            { from: { start: 1, end: 2 }, to: { start: 1, end: 1 } },
        ])
    })

    it('finds nothing in equal texts', () => {
        expect(lineHunks(BUFFER, BUFFER)).toEqual([])
    })
})

describe('accepting and rejecting one hunk', () => {
    const [intro, bullet] = lineHunks(BUFFER, PROPOSAL)

    it('accepting writes only that hunk into the buffer', () => {
        expect(acceptHunk(BUFFER, PROPOSAL, intro)).toBe(BUFFER.replace('intro', 'A sharper intro'))
    })

    it('rejecting puts only that hunk back in the proposal', () => {
        expect(rejectHunk(BUFFER, PROPOSAL, bullet)).toBe(
            BUFFER.replace('intro', 'A sharper intro'),
        )
    })

    it('accepting every hunk, or rejecting every hunk, leaves the two texts equal', () => {
        const hunks = lineHunks(BUFFER, PROPOSAL)
        expect(hunks.reduceRight((b, h) => acceptHunk(b, PROPOSAL, h), BUFFER)).toBe(PROPOSAL)
        expect(hunks.reduceRight((p, h) => rejectHunk(BUFFER, p, h), PROPOSAL)).toBe(BUFFER)
    })

    it('handles an inserted and a deleted line', () => {
        const [insert] = lineHunks('a\nc', 'a\nb\nc')
        expect(acceptHunk('a\nc', 'a\nb\nc', insert)).toBe('a\nb\nc')
        expect(rejectHunk('a\nc', 'a\nb\nc', insert)).toBe('a\nc')
        const [remove] = lineHunks('a\nb\nc', 'a\nc')
        expect(acceptHunk('a\nb\nc', 'a\nc', remove)).toBe('a\nc')
    })

    it('knows a hunk that runs past either text', () => {
        const hunk = { from: { start: 6, end: 9 }, to: { start: 6, end: 7 } }
        expect(hunkFits(BUFFER, PROPOSAL, hunk)).toBe(false)
        expect(hunkFits(BUFFER, PROPOSAL, intro)).toBe(true)
    })
})

describe('overlaps', () => {
    it.each([
        [{ start: 1, end: 3 }, { start: 2, end: 4 }, true],
        [{ start: 1, end: 3 }, { start: 3, end: 4 }, false],
        // An insertion touching a change belongs with it.
        [{ start: 3, end: 3 }, { start: 1, end: 3 }, true],
        [{ start: 3, end: 3 }, { start: 3, end: 3 }, true],
        [{ start: 5, end: 5 }, { start: 1, end: 3 }, false],
    ])('%j and %j: %s', (a, b, expected) => {
        expect(overlaps(a, b)).toBe(expected)
        expect(overlaps(b, a)).toBe(expected)
    })
})

describe('stale spans', () => {
    it('a rejected hunk takes its own span, and the spans after it move with its lines', () => {
        // The rejected hunk had 3 proposed lines for 1 buffer line: later lines move up by 2.
        const hunk = { from: { start: 2, end: 3 }, to: { start: 2, end: 5 } }
        expect(
            staleAfterReject(
                [
                    { start: 0, end: 1 },
                    { start: 3, end: 4 },
                    { start: 8, end: 9 },
                ],
                hunk,
            ),
        ).toEqual([
            { start: 0, end: 1 },
            { start: 6, end: 7 },
        ])
    })

    it('rejecting the stale hunks keeps the rest of the proposal', () => {
        const [, bullet] = lineHunks(BUFFER, PROPOSAL)
        const stale = [{ start: bullet.to.start, end: bullet.to.start + 1 }]
        expect(withoutStale(BUFFER, PROPOSAL, stale)).toBe(
            BUFFER.replace('intro', 'A sharper intro'),
        )
        expect(withoutStale(BUFFER, PROPOSAL, [])).toBe(PROPOSAL)
    })
})

describe('rebase onto a buffer the user changed', () => {
    it('moves a proposal past a change elsewhere, keeping every edit', () => {
        const typed = BUFFER.replace('BSc', 'BSc, MSc')
        expect(rebase(BUFFER, PROPOSAL, [], typed)).toEqual({
            text: PROPOSAL.replace('BSc', 'BSc, MSc'),
            stale: [],
        })
    })

    it('follows lines the user added above an edit', () => {
        const typed = `---\nid: 1\n---\n${BUFFER}`
        const { text, stale } = rebase(BUFFER, PROPOSAL, [], typed)
        expect(text).toBe(`---\nid: 1\n---\n${PROPOSAL}`)
        expect(stale).toEqual([])
    })

    it("flags an edit whose lines the user changed, keeping the AI's lines there", () => {
        const typed = BUFFER.replace('- led a team', '- led the platform team')
        const { text, stale } = rebase(BUFFER, PROPOSAL, [], typed)
        expect(text).toBe(PROPOSAL)
        const [intro, bullet] = lineHunks(typed, text)
        expect(isStale(bullet, stale)).toBe(true)
        // The intro's edit, clear of the change, still applies.
        expect(isStale(intro, stale)).toBe(false)
        expect(withoutStale(typed, text, stale)).toBe(typed.replace('intro', 'A sharper intro'))
    })

    it('takes a change the user made the same way as the AI as done, not stale', () => {
        const typed = BUFFER.replace('intro', 'A sharper intro')
        const { text, stale } = rebase(BUFFER, PROPOSAL, [], typed)
        expect(text).toBe(PROPOSAL)
        expect(stale).toEqual([])
        expect(lineHunks(typed, text)).toHaveLength(1)
    })

    it('flags an edit whose lines the user deleted', () => {
        const typed = BUFFER.replace('- led a team\n', '')
        const { stale } = rebase(BUFFER, PROPOSAL, [], typed)
        expect(stale).toHaveLength(1)
    })

    it('keeps a stale edit stale through a later change elsewhere', () => {
        const typed = BUFFER.replace('- led a team', '- led the platform team')
        const first = rebase(BUFFER, PROPOSAL, [], typed)
        const later = typed.replace('BSc', 'BA')
        const second = rebase(typed, first.text, first.stale, later)
        const hunks = lineHunks(later, second.text)
        expect(hunks.filter((h) => isStale(h, second.stale))).toHaveLength(1)
        expect(hunks.filter((h) => !isStale(h, second.stale))).toHaveLength(1)
    })
})

describe('hunkOfLineChange', () => {
    it("reads Monaco's 1-based lines, with an end of 0 for an empty side", () => {
        expect(
            hunkOfLineChange({
                originalStartLineNumber: 2,
                originalEndLineNumber: 3,
                modifiedStartLineNumber: 2,
                modifiedEndLineNumber: 4,
            }),
        ).toEqual({ from: { start: 1, end: 3 }, to: { start: 1, end: 4 } })
        // An insertion after line 2, and a deletion after line 5.
        expect(
            hunkOfLineChange({
                originalStartLineNumber: 2,
                originalEndLineNumber: 0,
                modifiedStartLineNumber: 3,
                modifiedEndLineNumber: 3,
            }),
        ).toEqual({ from: { start: 2, end: 2 }, to: { start: 2, end: 3 } })
        expect(
            hunkOfLineChange({
                originalStartLineNumber: 6,
                originalEndLineNumber: 6,
                modifiedStartLineNumber: 5,
                modifiedEndLineNumber: 0,
            }),
        ).toEqual({ from: { start: 5, end: 6 }, to: { start: 5, end: 5 } })
    })
})
