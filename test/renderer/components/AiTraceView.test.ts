// The "Full AI messages" view: a traced session laid out as the model saw it, each part
// marked by whose it is. Guards the order of the blocks, that a part's kind reaches the
// page, and that the app's long context starts folded so the user's message isn't buried.
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import AiTraceView from '../../../src/components/dev/AiTraceView.vue'
import type { AiTraceSession } from '../../../src/composables/aiTrace'

const CANARY = '🐤'

const session = (extra: Partial<AiTraceSession> = {}): AiTraceSession => ({
    id: 'a',
    systemPrompt: 'Be brief.',
    model: 'Fake Large',
    entries: [
        {
            type: 'input',
            spans: [
                { kind: 'system', text: 'Context.\n\n' },
                { kind: 'shown', text: 'Tighten it.' },
            ],
        },
        {
            type: 'output',
            spans: [
                { kind: 'hidden', text: `${CANARY}\n` },
                { kind: 'shown', text: 'Done. ' },
                { kind: 'hidden', text: '<edit>x</edit>' },
            ],
        },
    ],
    ...extra,
})

const view = (sessions: AiTraceSession[]) => mount(AiTraceView, { props: { sessions } })

/** Each unfolded part as [kind, text], in page order. */
const parts = (wrapper: ReturnType<typeof view>) =>
    wrapper.findAll('span[title]').map((s) => [s.attributes('title'), s.text()])

describe('the key', () => {
    // covers DEV-18
    it('names the three kinds', () => {
        const key = view([]).get('p').text()
        expect(key).toContain('System')
        expect(key).toContain('Hidden model output')
        expect(key).toContain('Shown in the chat')
    })
})

describe('a chat with nothing traced', () => {
    // covers DEV-20
    it('says so', () => {
        expect(view([]).text()).toContain(
            'No full messages for this chat yet. They are kept for sessions that start while developer features are on.',
        )
    })
})

describe('a traced session', () => {
    // covers DEV-17
    it('reads its model, then the system prompt, each turn and each reply in order', () => {
        const wrapper = view([session()])
        expect(wrapper.text()).toContain('Session started · Fake Large')
        expect(wrapper.findAll('h3').map((h) => h.text())).toEqual([
            'System prompt',
            'To the model',
            'From the model',
        ])
        expect(wrapper.text()).not.toContain('No full messages')
    })

    // covers DEV-17
    it('shows each session of a chat in turn', () => {
        const wrapper = view([session(), session({ id: 'b', model: 'Fake Small', entries: [] })])
        expect(wrapper.text()).toContain('Session started · Fake Large')
        expect(wrapper.text()).toContain('Session started · Fake Small')
        expect(wrapper.findAll('h3')).toHaveLength(4)
    })

    // covers DEV-18
    it('marks every part with its kind', () => {
        const wrapper = view([session()])
        expect(parts(wrapper)).toEqual([
            ['System', 'Be brief.'],
            ['System', 'Context.'],
            ['Shown in the chat', 'Tighten it.'],
            ['Hidden model output', CANARY],
            ['Shown in the chat', 'Done.'],
            ['Hidden model output', '<edit>x</edit>'],
        ])
        const tints = wrapper.findAll('span[title]').map((s) => s.classes().at(-1))
        expect(tints).toEqual([
            'tw-trace-system',
            'tw-trace-system',
            'tw-trace-shown',
            'tw-trace-hidden',
            'tw-trace-shown',
            'tw-trace-hidden',
        ])
    })
})

describe('long text from the app', () => {
    const long = 'x'.repeat(801)

    // covers DEV-19
    it('starts folded under its length', () => {
        const wrapper = view([session({ systemPrompt: long, entries: [] })])
        const fold = wrapper.get('details')
        expect(fold.attributes('open')).toBeUndefined()
        expect(fold.get('summary').text()).toBe(`${(801).toLocaleString()} characters from the app`)
        expect(fold.text()).toContain(long)
    })

    // covers DEV-19
    it('stays open at 800 characters, and however long the model or the user wrote', () => {
        const wrapper = view([
            session({
                systemPrompt: 'x'.repeat(800),
                entries: [
                    { type: 'input', spans: [{ kind: 'shown', text: long }] },
                    {
                        type: 'output',
                        spans: [
                            { kind: 'hidden', text: `${CANARY}\n` },
                            { kind: 'shown', text: long },
                        ],
                    },
                ],
            }),
        ])
        expect(wrapper.find('details').exists()).toBe(false)
    })
})
