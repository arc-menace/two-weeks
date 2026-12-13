// How main marks what the dev trace shows: the canary gate's and each filter's own marks
// put together into one reply, and where the user's words sit in a turn. A wrong mark
// shows the developer something other than what the chat did, in the one view meant to
// settle that.
import { describe, expect, it } from 'vitest'
import {
    joinTurn,
    SpanChain,
    turnSpans,
    userTurn,
    type SpanSink,
} from '../../../src/main/ai/aiTrace'
import { CANARY, CanaryGate } from '../../../src/main/ai/canary'
import { fillTurn } from '../../../src/main/ai/prompts'
import { TaggedBlockFilter } from '../../../src/main/ai/taggedBlocks'
import { appendSpans, type AiTraceSpan } from '../../../src/shared/aiTrace'

const collect = () => {
    const spans: AiTraceSpan[] = []
    const sink: SpanSink = (kind, text) => appendSpans(spans, [{ kind, text }])
    return { spans, sink }
}

describe("the canary gate's marks", () => {
    function marked(chunks: string[]) {
        const { spans, sink } = collect()
        const gate = new CanaryGate(sink)
        let passed = ''
        for (const chunk of chunks) passed += gate.push(chunk)
        gate.end()
        return { passed, spans }
    }

    it.each([
        `${CANARY}\nHello.`,
        `\n  ${CANARY}️\n\nHello.`,
        `${CANARY} on the same line`,
        'Sure thing! No canary.',
        CANARY.slice(0, 1),
        '   ',
        '',
    ])('marks all of %j, in order, shown exactly where it passed it on', (text) => {
        for (const chunks of [[text], [...text]]) {
            const { passed, spans } = marked(chunks)
            expect(spans.map((s) => s.text).join('')).toBe(text)
            const shown = spans.filter((s) => s.kind === 'shown').map((s) => s.text)
            expect(shown.join('')).toBe(passed)
        }
    })

    it('hides space before the canary, the emoji selector and blank lines after it', () => {
        expect(marked([`\n  ${CANARY}️\n\nHello.`]).spans).toEqual([
            { kind: 'hidden', text: `\n  ${CANARY}️\n\n` },
            { kind: 'shown', text: 'Hello.' },
        ])
    })

    it('hides all of a reply with no canary', () => {
        expect(marked(['Sure ', 'thing!']).spans).toEqual([{ kind: 'hidden', text: 'Sure thing!' }])
    })

    it('hides half a canary left at the end of a turn', () => {
        const half = CANARY.slice(0, 1)
        expect(marked([half]).spans).toEqual([{ kind: 'hidden', text: half }])
    })
})

describe('SpanChain', () => {
    /** A gate and two chained filters wired as a chat wires them, fed `chunks` as one turn. */
    function run(chunks: string[], { finish = true } = {}) {
        const out: AiTraceSpan[] = []
        const chain = new SpanChain((spans) => appendSpans(out, spans))
        const gate = new CanaryGate(chain.gate)
        const first = new TaggedBlockFilter('<edit>', '</edit>')
        const second = new TaggedBlockFilter('<style-edit>', '</style-edit>')
        const sinks = chain.setFilters(2)
        first.onSpan = sinks[0]!
        second.onSpan = sinks[1]!
        let shown = ''
        for (const chunk of chunks) shown += second.push(first.push(gate.push(chunk)))
        if (finish) {
            gate.end()
            shown += second.push(first.flush()) + second.flush()
            chain.finish()
        }
        return { out, shown }
    }

    it.each([
        'Plain text.',
        'Before <edit>a</edit> between <style-edit>b</style-edit> after',
        '<style-edit>a</style-edit><edit>b</edit>',
        '<edit>a <style-edit>b</style-edit> c</edit> done',
        '<style-edit> a <edit> b </edit> c </style-edit> done',
        '<style-edit> a <edit> b </style-edit> c </edit> d',
        '<style-<edit>a</edit>edit>b</style-edit> c',
        'On it. <edit>never closed',
        'Ends with half a tag <style-ed',
    ])('marks all of %j, shown exactly where the chain showed it', (body) => {
        const text = `${CANARY}\n${body}`
        for (const chunks of [[text], [...text]]) {
            const { out, shown } = run(chunks)
            expect(out.map((s) => s.text).join('')).toBe(text)
            expect(
                out
                    .filter((s) => s.kind === 'shown')
                    .map((s) => s.text)
                    .join(''),
            ).toBe(shown)
        }
    })

    it('hides a block of the second kind that only forms once a block of the first is gone', () => {
        expect(run([`${CANARY}\n<style-<edit>a</edit>edit>b</style-edit> c`]).out).toEqual([
            { kind: 'hidden', text: `${CANARY}\n<style-<edit>a</edit>edit>b</style-edit>` },
            { kind: 'shown', text: ' c' },
        ])
    })

    it('sends what every stage has settled while the reply still arrives', () => {
        const { out } = run([`${CANARY}\nOn it. <edit>x</edit> and <st`], { finish: false })
        // "<st" may open a style block, so the second filter still holds it.
        expect(out).toEqual([
            { kind: 'hidden', text: `${CANARY}\n` },
            { kind: 'shown', text: 'On it. ' },
            { kind: 'hidden', text: '<edit>x</edit>' },
            { kind: 'shown', text: ' and ' },
        ])
    })

    it('keeps text a stage showed as shown when the next stage never got it', () => {
        const out: AiTraceSpan[] = []
        const chain = new SpanChain((spans) => appendSpans(out, spans))
        chain.setFilters(1)
        chain.gate('shown', 'dropped by the feature')
        expect(out).toEqual([])
        chain.finish()
        expect(out).toEqual([{ kind: 'shown', text: 'dropped by the feature' }])
    })

    it('ignores the filters of a reply that has ended', () => {
        const out: AiTraceSpan[] = []
        const chain = new SpanChain((spans) => appendSpans(out, spans))
        const [old] = chain.setFilters(1)
        chain.setFilters(0)
        old!('hidden', 'late')
        chain.gate('shown', 'next')
        expect(out).toEqual([{ kind: 'shown', text: 'next' }])
    })
})

describe("where the user's words sit in a turn", () => {
    it('marks them shown and what the app put around them system', () => {
        expect(turnSpans(joinTurn(['Context.', userTurn('Tighten it.'), 'Footer.']))).toEqual([
            { kind: 'system', text: 'Context.\n\n' },
            { kind: 'shown', text: 'Tighten it.' },
            { kind: 'system', text: '\n\nFooter.' },
        ])
    })

    it('marks the words where they were put, not where the same words first appear', () => {
        const turn = joinTurn(['Earlier you said: shorter', userTurn('shorter'), 'Thanks.'])
        expect(turnSpans(turn)).toEqual([
            { kind: 'system', text: 'Earlier you said: shorter\n\n' },
            { kind: 'shown', text: 'shorter' },
            { kind: 'system', text: '\n\nThanks.' },
        ])
    })

    it('marks a turn with no words of the user all system', () => {
        expect(turnSpans(joinTurn(['Fix your edits.']))).toEqual([
            { kind: 'system', text: 'Fix your edits.' },
        ])
    })

    it('skips empty parts as a blank-line join does', () => {
        const turn = joinTurn(['', null, false, 'A', userTurn('b')])
        expect(turn.text).toBe('A\n\nb')
        expect(turnSpans(turn).at(-1)).toEqual({ kind: 'shown', text: 'b' })
    })

    it('keeps them marked through a filled template', () => {
        const turn = fillTurn('Said so far: {{transcript}}\n\nCarry on: {{next}} ({{unknown}})', {
            transcript: 'yes {{next}}',
            next: userTurn('yes'),
        })
        expect(turn.text).toBe('Said so far: yes {{next}}\n\nCarry on: yes ({{unknown}})')
        expect(turnSpans(turn)).toEqual([
            { kind: 'system', text: 'Said so far: yes {{next}}\n\nCarry on: ' },
            { kind: 'shown', text: 'yes' },
            { kind: 'system', text: ' ({{unknown}})' },
        ])
    })
})
