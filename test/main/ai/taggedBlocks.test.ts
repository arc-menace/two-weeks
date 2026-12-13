// The filter between a model's stream and the chat, with tags of the caller's
// choosing (the interview's own tags are covered in workExperienceUpdate.test.ts).
// A leaked tag shows the user raw edit blocks; a swallowed one hides the reply.
import { describe, expect, it } from 'vitest'
import { TaggedBlockFilter } from '../../../src/main/ai/taggedBlocks'
import { appendSpans, type AiTraceSpan } from '../../../src/shared/aiTrace'

const filter = () => new TaggedBlockFilter('<edit>', '</edit>')

// What the filter tells the dev trace: a mark that disagrees with what it passed on shows
// the developer a block as shown that the chat hid, or the reverse.
describe("the filter's marks for the dev trace", () => {
    /** Runs `chunks` through a filter as one turn, and what it passed on and marked. */
    function marked(chunks: string[]) {
        const f = filter()
        const spans: AiTraceSpan[] = []
        f.onSpan = (kind, text) => appendSpans(spans, [{ kind, text }])
        let passed = ''
        for (const chunk of chunks) passed += f.push(chunk)
        passed += f.flush()
        return { passed, spans }
    }

    const TEXTS = [
        'Plain text.',
        'Before <edit>a</edit> after',
        '<edit>a</edit><edit>b</edit>',
        'On it. <edit>never closed',
        'Closed first </edit> then <edit>a</edit> text',
        'Ends with half a tag <ed',
        'A <edge> that only looks like a tag',
    ]

    it.each(TEXTS)('marks all of %j, in order, shown exactly where it passed it on', (text) => {
        for (const chunks of [[text], [...text]]) {
            const { passed, spans } = marked(chunks)
            expect(spans.map((s) => s.text).join('')).toBe(text)
            const shown = spans.filter((s) => s.kind === 'shown').map((s) => s.text)
            expect(shown.join('')).toBe(passed)
        }
    })

    it('marks a block and its tags hidden and the text either side shown', () => {
        expect(marked(['Before <edit>a</edit> after']).spans).toEqual([
            { kind: 'shown', text: 'Before ' },
            { kind: 'hidden', text: '<edit>a</edit>' },
            { kind: 'shown', text: ' after' },
        ])
    })

    it('marks the rest of a turn after a block left open as hidden', () => {
        expect(marked(['On it. <edit>half a blo']).spans).toEqual([
            { kind: 'shown', text: 'On it. ' },
            { kind: 'hidden', text: '<edit>half a blo' },
        ])
    })

    it('holds back the mark for a tail that may be half a tag until it settles', () => {
        const f = filter()
        const spans: AiTraceSpan[] = []
        f.onSpan = (kind, text) => appendSpans(spans, [{ kind, text }])
        f.push('On it. <ed')
        expect(spans).toEqual([{ kind: 'shown', text: 'On it. ' }])
        f.flush()
        expect(spans).toEqual([{ kind: 'shown', text: 'On it. <ed' }])
    })
})

describe('TaggedBlockFilter', () => {
    it('passes text with no block through', () => {
        const f = filter()
        expect(f.push('Hello there.')).toBe('Hello there.')
        expect(f.takeBlocks()).toEqual([])
    })

    it('hides a block and hands back its body', () => {
        const f = filter()
        expect(f.push('Done.<edit>body</edit> Bye.')).toBe('Done. Bye.')
        expect(f.takeBlocks()).toEqual(['body'])
        expect(f.takeBlocks()).toEqual([])
    })

    it('collects every block in one chunk, in order', () => {
        const f = filter()
        expect(f.push('<edit>one</edit>and<edit>two</edit>')).toBe('and')
        expect(f.takeBlocks()).toEqual(['one', 'two'])
    })

    it('never leaks a tag split across chunks, one character at a time', () => {
        const f = filter()
        let visible = ''
        for (const char of 'Hi <edit>secret</edit> there') visible += f.push(char)
        expect(visible + f.flush()).toBe('Hi  there')
        expect(f.takeBlocks()).toEqual(['secret'])
    })

    it('lets through text that only looks like the start of a tag', () => {
        const f = filter()
        expect(f.push('a <ed')).toBe('a ')
        expect(f.push('ge> b')).toBe('<edge> b')
    })

    it('says when it is inside a block that has not closed', () => {
        const f = filter()
        f.push('text <edit>half')
        expect(f.inBlock).toBe(true)
        f.push('</edit>')
        expect(f.inBlock).toBe(false)
    })

    it('drops an unclosed block on flush and starts clean', () => {
        const f = filter()
        f.push('<edit>never closed')
        expect(f.flush()).toBe('')
        expect(f.inBlock).toBe(false)
        expect(f.takeBlocks()).toEqual([])
        expect(f.push('next reply')).toBe('next reply')
    })

    it('flushes a held-back tail that turned out to be text', () => {
        const f = filter()
        expect(f.push('ends with <ed')).toBe('ends with ')
        expect(f.flush()).toBe('<ed')
    })
})
