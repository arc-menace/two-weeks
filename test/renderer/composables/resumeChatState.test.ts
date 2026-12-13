// The resume and question chats' renderer state machine against its own table: every
// action from every kind of state, and the one stale-session check. A move the table
// lacks is a state the UI was never designed for; a stale action that lands writes a
// dead session's result into the live one.
import { describe, expect, it } from 'vitest'
import { cliMessage } from '../helpers/models'
import {
    blankChat,
    CHAT_TURN_TRANSITIONS,
    chatReducer,
    chatReplyOf,
    chatSessionOf,
    editLanded,
    type ChatAction,
    type ChatState,
    type ChatTurnName,
} from '../../../src/composables/resumeChatState'
import type { ResumeChatEventBody } from '../../../src/shared/resumeChat'

const SESSION = '11111111-1111-4111-8111-111111111111'
const NEXT = '22222222-2222-4222-8222-222222222222'
const STALE = '33333333-3333-4333-8333-333333333333'

const DOC = '- Built internal tools\n'
const EDITED = '- Built a triage tool\n'
const FILES = { document: DOC, style: null }

const event = (
    body: ResumeChatEventBody,
    sessionId = SESSION,
    landing?: { current: string | null; skipped: string },
): ChatAction => ({ type: 'event', event: { ...body, sessionId }, now: 5000, landing })

const run = (actions: ChatAction[], from = blankChat()) => actions.reduce(chatReducer, from)

const send = (sessionId = SESSION, files = FILES): ChatAction => ({
    type: 'send',
    sessionId,
    message: 'Tighten it.',
    files,
    now: 1000,
})
const started: ChatAction = { type: 'started', sessionId: SESSION }
const hello = event({ type: 'text', text: 'Which bullet?' })
const turnEnd = event({ type: 'turnEnd' })
const edit = event({ type: 'document', text: EDITED }, SESSION, {
    current: DOC,
    skipped: 'skipped',
})
const SAVED = [
    { role: 'user' as const, text: 'Shorten it.' },
    { role: 'assistant' as const, text: 'Cut two bullets.' },
]

/** One or more states of every turn, with and without a conversation to carry on. */
const SAMPLES: Record<string, ChatState> = {
    idle: blankChat(),
    starting: run([send()]),
    'starting, with text': run([send(), hello]),
    'replying, empty': run([send(), started]),
    'replying, editing': run([send(), started, hello, event({ type: 'editing' })]),
    'replying, checking': run([send(), started, edit, event({ type: 'checking' })]),
    waiting: run([send(), started, hello, turnEnd]),
    'waiting, edited': run([send(), started, edit, turnEnd]),
    'waiting, after a send': run([send(), started, hello, turnEnd, send(), turnEnd]),
    stopped: run([send(), started, hello, turnEnd, { type: 'stop', now: 2000 }]),
    'stopped, restored': run([{ type: 'restore', messages: SAVED }]),
    'idle, after a refused start': run([
        send(),
        { type: 'startFailed', sessionId: SESSION, error: 'no' },
    ]),
}

/** Every action, aimed at the session a state has (or a fresh one). */
function actionsFor(state: ChatState): ChatAction[] {
    const sessionId = chatSessionOf(state.turn) ?? SESSION
    const landing = { current: DOC, skipped: 'skipped' }
    const bodies: ResumeChatEventBody[] = [
        { type: 'text', text: 'more' },
        { type: 'editing' },
        { type: 'checking' },
        { type: 'document', text: EDITED },
        { type: 'style', text: '#set page()' },
        { type: 'turnEnd', usage: { inputTokens: 1, outputTokens: 1 } },
        { type: 'usage', usage: { inputTokens: 1, outputTokens: 1 } },
        { type: 'error', message: cliMessage('boom') },
        { type: 'ended' },
    ]
    return [
        ...bodies.map((b) => event(b, sessionId, landing)),
        send(sessionId),
        send(NEXT),
        { type: 'started', sessionId },
        { type: 'startFailed', sessionId, error: 'no' },
        { type: 'replyFailed', sessionId, error: 'no' },
        { type: 'stop', now: 3000 },
        { type: 'restore', messages: SAVED },
        { type: 'reset' },
        { type: 'buffer', files: FILES },
        { type: 'buffer', files: { document: EDITED, style: null } },
        { type: 'undo', id: state.undoableId ?? 0 },
    ]
}

describe('CHAT_TURN_TRANSITIONS', () => {
    it.each(Object.entries(SAMPLES))('allows every action from %s', (_, state) => {
        for (const action of actionsFor(state)) {
            const next = chatReducer(state, action)
            expect(CHAT_TURN_TRANSITIONS[state.turn.name], action.type).toContain(next.turn.name)
        }
    })

    it('has no move the reducer never makes', () => {
        const seen = new Set<string>()
        for (const state of Object.values(SAMPLES)) {
            for (const action of actionsFor(state)) {
                seen.add(`${state.turn.name}>${chatReducer(state, action).turn.name}`)
            }
        }
        const listed = Object.entries(CHAT_TURN_TRANSITIONS).flatMap(([from, tos]) =>
            tos.map((to) => `${from}>${to}`),
        )
        expect(listed.filter((m) => !seen.has(m))).toEqual([])
    })

    it('covers every turn', () => {
        const names = Object.values(SAMPLES).map((s) => s.turn.name)
        const all: ChatTurnName[] = ['idle', 'starting', 'replying', 'waiting', 'stopped']
        expect(new Set(names)).toEqual(new Set(all))
    })
})

describe('the reply', () => {
    it('is one activity at a time, so editing and checking never hold together', () => {
        const editing = run([event({ type: 'editing' })], SAMPLES['replying, empty'])
        expect(chatReplyOf(editing.turn)?.activity).toBe('editing')
        const checking = chatReducer(editing, event({ type: 'checking' }))
        expect(chatReplyOf(checking.turn)?.activity).toBe('checking')
        const erred = chatReducer(checking, event({ type: 'error', message: cliMessage('x') }))
        expect(chatReplyOf(erred.turn)?.activity).toBe('thinking')
    })

    it('goes with the turn, so nothing of it outlives the reply', () => {
        for (const state of [SAMPLES.waiting, SAMPLES.stopped, SAMPLES.idle]) {
            expect(chatReplyOf(state.turn)).toBeNull()
        }
    })

    it('lands an edit only on the buffer main was sent', () => {
        const from = SAMPLES['replying, empty']
        const landed = chatReducer(from, edit)
        expect(editLanded(from, landed, 'document')).toBe(true)
        expect(chatReplyOf(landed.turn)?.expected.document).toBe(EDITED)
        const moved = chatReducer(
            from,
            event({ type: 'document', text: EDITED }, SESSION, {
                current: 'typed',
                skipped: 'skipped',
            }),
        )
        expect(editLanded(from, moved, 'document')).toBe(false)
        expect(moved.error).toBe('skipped')
    })

    it('puts its time, tokens and edit on its bubble at the end', () => {
        const ended = chatReducer(
            run([edit], SAMPLES['replying, empty']),
            event({ type: 'turnEnd', usage: { inputTokens: 9, outputTokens: 1 } }),
        )
        expect(ended.messages.at(-1)).toMatchObject({
            role: 'assistant',
            seconds: 4,
            usage: { inputTokens: 9, outputTokens: 1 },
            edit: { before: DOC, after: EDITED, undone: false },
        })
    })
})

describe('undo', () => {
    const undoable = chatReducer(SAMPLES['waiting, edited'], {
        type: 'buffer',
        files: { document: EDITED, style: null },
    })
    const replyId = undoable.messages.at(-1)!.id

    it('is offered while the buffer is as the reply left it', () => {
        expect(undoable.undoableId).toBe(replyId)
        const typed = chatReducer(undoable, {
            type: 'buffer',
            files: { document: 'typed', style: null },
        })
        expect(typed.undoableId).toBeNull()
    })

    it('marks the edit undone, notes it, and reports it with the next message once', () => {
        const undone = chatReducer(undoable, { type: 'undo', id: replyId })
        expect(undone.messages.find((m) => m.id === replyId)?.edit?.undone).toBe(true)
        expect(undone.messages.at(-1)).toMatchObject({ role: 'note' })
        const sent = chatReducer(undone, send(SESSION, FILES))
        expect(chatReplyOf(sent.turn)?.undid).toBe(replyId)
        expect(sent.untoldUndo).toBeNull()
    })

    it('reports it again when main refuses the message that carried it', () => {
        const undone = chatReducer(undoable, { type: 'undo', id: replyId })
        const refused = run(
            [send(SESSION, FILES), { type: 'replyFailed', sessionId: SESSION, error: 'no' }],
            undone,
        )
        expect(refused.untoldUndo).toBe(replyId)
        expect(refused.turn.name).toBe('waiting')
    })

    it('is refused while the model has the turn', () => {
        const replying = chatReducer(undoable, send())
        expect(chatReducer(replying, { type: 'undo', id: replyId })).toBe(replying)
    })
})

describe('the stale check', () => {
    const live = Object.entries(SAMPLES).filter(([, s]) => chatSessionOf(s.turn))

    it.each(live)("drops another session's events and results from %s", (_, state) => {
        const stale: ChatAction[] = [
            event({ type: 'text', text: 'ghost' }, STALE),
            event({ type: 'document', text: 'ghost' }, STALE, { current: DOC, skipped: 'x' }),
            event({ type: 'turnEnd' }, STALE),
            event({ type: 'error', message: cliMessage('ghost') }, STALE),
            event({ type: 'ended' }, STALE),
            { type: 'started', sessionId: STALE },
            { type: 'startFailed', sessionId: STALE, error: 'ghost' },
            { type: 'replyFailed', sessionId: STALE, error: 'ghost' },
            send(STALE),
        ]
        for (const action of stale) expect(chatReducer(state, action)).toBe(state)
    })

    it('drops a start failure that lands after a reset', () => {
        const reset = run([send(), { type: 'reset' }])
        const late = chatReducer(reset, { type: 'startFailed', sessionId: SESSION, error: 'x' })
        expect(late).toBe(reset)
    })

    // Main can end a session before the call that failed on it answers.
    it('takes the bubble back when a send fails after its session ended', () => {
        const ended = run([send(), event({ type: 'ended' })], SAMPLES.waiting)
        const late = chatReducer(ended, {
            type: 'replyFailed',
            sessionId: SESSION,
            error: 'This chat has ended.',
        })
        expect(late.turn.name).toBe('stopped')
        expect(late.messages.map((m) => m.role)).toEqual(['user', 'assistant'])
        expect(late.error).toBe('This chat has ended.')
    })

    it('drops a failure from a session older than the one just stopped', () => {
        const stopped = SAMPLES.stopped
        for (const type of ['replyFailed', 'startFailed'] as const) {
            expect(chatReducer(stopped, { type, sessionId: STALE, error: 'x' })).toBe(stopped)
        }
    })
})
