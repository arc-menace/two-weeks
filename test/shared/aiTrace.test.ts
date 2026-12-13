// How the dev trace joins the pieces main sends: a reply arrives a piece at a time, and
// a wrong join splits one span in two or runs a hidden piece into a shown one.
import { describe, expect, it } from 'vitest'
import { appendSpans, type AiTraceSpan } from '../../src/shared/aiTrace'

describe('appendSpans', () => {
    it('joins a piece onto a neighbour of the same kind', () => {
        const spans: AiTraceSpan[] = [{ kind: 'shown', text: 'Hel' }]
        expect(appendSpans(spans, [{ kind: 'shown', text: 'lo' }])).toEqual([
            { kind: 'shown', text: 'Hello' },
        ])
    })

    it('keeps pieces of different kinds apart, in order', () => {
        expect(
            appendSpans(
                [],
                [
                    { kind: 'hidden', text: 'a' },
                    { kind: 'shown', text: 'b' },
                    { kind: 'hidden', text: 'c' },
                ],
            ),
        ).toEqual([
            { kind: 'hidden', text: 'a' },
            { kind: 'shown', text: 'b' },
            { kind: 'hidden', text: 'c' },
        ])
    })

    it('drops empty pieces, so they never split a span', () => {
        expect(
            appendSpans(
                [],
                [
                    { kind: 'shown', text: 'a' },
                    { kind: 'hidden', text: '' },
                    { kind: 'shown', text: 'b' },
                ],
            ),
        ).toEqual([{ kind: 'shown', text: 'ab' }])
    })
})
