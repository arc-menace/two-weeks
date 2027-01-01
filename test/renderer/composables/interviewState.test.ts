// The interview's renderer state machine against its own table: every action from
// every kind of state, and the one stale-session check. A move the table lacks is a
// state the UI was never designed for; a stale action that lands writes a dead
// session's result into the live one.
import { describe, expect, it } from 'vitest'
import { cliMessage } from '../helpers/models'
import {
    blankInterview,
    INTERVIEW_TURN_TRANSITIONS,
    interviewReducer,
    sessionOf,
    type InterviewAction,
    type InterviewState,
    type InterviewTurnName,
} from '../../../src/composables/interviewState'
import type {
    InterviewEventBody,
    InterviewWorkingCopy,
    SavedInterview,
} from '../../../src/shared/ai'

const SESSION = '11111111-1111-4111-8111-111111111111'
const NEXT = '22222222-2222-4222-8222-222222222222'
const STALE = '33333333-3333-4333-8333-333333333333'
const TRANSCRIPT = '44444444-4444-4444-8444-444444444444'

const COPY: InterviewWorkingCopy = {
    subject: {
        title: 'Engineer',
        companyName: null,
        startMonth: null,
        endMonth: null,
        current: false,
        description: null,
        tags: [],
    },
    entries: [],
}

const saved = (withReply: boolean): SavedInterview => ({
    id: TRANSCRIPT,
    draft: null,
    messages: withReply ? [{ role: 'assistant', text: 'Hello' }] : [{ role: 'note', text: 'n' }],
    workingCopy: COPY,
    startCopy: null,
    usage: null,
})

const event = (body: InterviewEventBody, sessionId = SESSION): InterviewAction => ({
    type: 'event',
    event: { ...body, sessionId },
})

const run = (actions: InterviewAction[], from = blankInterview()) =>
    actions.reduce(interviewReducer, from)

const start: InterviewAction = { type: 'start', sessionId: SESSION, transcriptId: TRANSCRIPT }
const started: InterviewAction = { type: 'started', sessionId: SESSION }
const hello = event({ type: 'text', text: 'Hello' })
const turnEnd = event({ type: 'turnEnd' })

/** One or more states of every turn, with and without a conversation to carry on. */
const SAMPLES: Record<string, InterviewState> = {
    idle: blankInterview(),
    'starting, fresh': run([start]),
    'starting, with text': run([start, hello]),
    'starting, resumed': run([
        { type: 'restore', saved: saved(true) },
        { type: 'resume', sessionId: SESSION, how: { message: 'More' } },
    ]),
    'replying, empty': run([start, started]),
    'replying, updating': run([start, started, hello, event({ type: 'updating' })]),
    'waiting, empty': run([start, started, turnEnd]),
    waiting: run([start, started, hello, turnEnd]),
    'waiting, after a send': run([
        start,
        started,
        hello,
        turnEnd,
        { type: 'send', text: 'Hi' },
        turnEnd,
    ]),
    paused: run([start, started, hello, turnEnd, { type: 'stop' }]),
    'paused, restored': run([{ type: 'restore', saved: saved(true) }]),
    ended: run([start, { type: 'stop' }]),
    'ended, restored': run([{ type: 'restore', saved: saved(false) }]),
}

/** Every action, aimed at the session and transcript a state has (or a fresh one). */
function actionsFor(state: InterviewState): InterviewAction[] {
    const sessionId = sessionOf(state.turn) ?? SESSION
    const transcriptId = state.transcriptId ?? TRANSCRIPT
    const bodies: InterviewEventBody[] = [
        { type: 'text', text: 'more' },
        { type: 'updating' },
        { type: 'turnEnd', usage: { inputTokens: 1, outputTokens: 1 } },
        { type: 'usage', usage: { inputTokens: 1, outputTokens: 1 } },
        { type: 'workingCopy', workingCopy: COPY, changed: ['subject'] },
        { type: 'error', message: cliMessage('boom') },
        { type: 'ended' },
    ]
    return [
        ...bodies.map((b) => event(b, sessionId)),
        { type: 'start', sessionId: NEXT, transcriptId: TRANSCRIPT },
        { type: 'resume', sessionId: NEXT, how: { message: 'Go on' } },
        { type: 'started', sessionId },
        { type: 'startFailed', sessionId, error: 'no' },
        { type: 'send', text: 'Answer' },
        { type: 'replyFailed', sessionId, error: 'no' },
        { type: 'stop' },
        { type: 'restore', saved: saved(true) },
        { type: 'restore', saved: saved(false) },
        { type: 'reset' },
        { type: 'edit' },
        { type: 'edited', transcriptId, workingCopy: COPY, note: 'You edited the job' },
        { type: 'editFailed', transcriptId, error: 'no' },
    ]
}

/** Every move the samples make, as "from>to". */
function movesSeen() {
    const seen = new Set<string>()
    for (const state of Object.values(SAMPLES)) {
        for (const action of actionsFor(state)) {
            const next = interviewReducer(state, action)
            seen.add(`${state.turn.name}>${next.turn.name}`)
        }
    }
    return seen
}

describe('INTERVIEW_TURN_TRANSITIONS', () => {
    it.each(Object.entries(SAMPLES))('allows every action from %s', (_, state) => {
        for (const action of actionsFor(state)) {
            const next = interviewReducer(state, action)
            expect(INTERVIEW_TURN_TRANSITIONS[state.turn.name], action.type).toContain(
                next.turn.name,
            )
        }
    })

    it('has no move the reducer never makes', () => {
        const seen = movesSeen()
        const listed = Object.entries(INTERVIEW_TURN_TRANSITIONS).flatMap(([from, tos]) =>
            tos.map((to) => `${from}>${to}`),
        )
        expect(listed.filter((m) => !seen.has(m))).toEqual([])
    })

    it('covers every turn', () => {
        const names = Object.values(SAMPLES).map((s) => s.turn.name)
        const all: InterviewTurnName[] = [
            'idle',
            'starting',
            'replying',
            'waiting',
            'paused',
            'ended',
        ]
        expect(new Set(names)).toEqual(new Set(all))
    })
})

describe('the stale check', () => {
    const live = Object.entries(SAMPLES).filter(([, s]) => sessionOf(s.turn))

    it.each(live)("drops another session's events and results from %s", (_, state) => {
        const stale: InterviewAction[] = [
            event({ type: 'text', text: 'ghost' }, STALE),
            event({ type: 'turnEnd' }, STALE),
            event({ type: 'error', message: cliMessage('ghost') }, STALE),
            event({ type: 'ended' }, STALE),
            { type: 'started', sessionId: STALE },
            { type: 'startFailed', sessionId: STALE, error: 'ghost' },
            { type: 'replyFailed', sessionId: STALE, error: 'ghost' },
        ]
        for (const action of stale) expect(interviewReducer(state, action)).toBe(state)
    })

    it.each(Object.entries(SAMPLES))(
        "drops another transcript's edit results from %s",
        (_, state) => {
            const other = '55555555-5555-4555-8555-555555555555'
            expect(
                interviewReducer(state, {
                    type: 'edited',
                    transcriptId: other,
                    workingCopy: COPY,
                    note: 'x',
                }),
            ).toBe(state)
            expect(
                interviewReducer(state, { type: 'editFailed', transcriptId: other, error: 'x' }),
            ).toBe(state)
        },
    )

    it('drops a send failure that lands after a reset', () => {
        const sending = run([{ type: 'send', text: 'Hi' }], SAMPLES.waiting)
        const reset = interviewReducer(sending, { type: 'reset' })
        const late = interviewReducer(reset, {
            type: 'replyFailed',
            sessionId: SESSION,
            error: 'x',
        })
        expect(late).toBe(reset)
        expect(late.error).toBeNull()
        expect(late.turn.name).toBe('idle')
    })

    // Main can end a session before the call that failed on it answers.
    it('takes the bubble back when a send fails after its session ended', () => {
        const sending = run([{ type: 'send', text: 'Hi' }], SAMPLES.waiting)
        const ended = interviewReducer(sending, event({ type: 'ended' }))
        const late = interviewReducer(ended, {
            type: 'replyFailed',
            sessionId: SESSION,
            error: 'This interview has ended.',
        })
        expect(late.turn.name).toBe('paused')
        expect(late.messages.map((m) => m.text)).toEqual(['Hello'])
        expect(late.error).toBe('This interview has ended.')
    })

    it('takes the bubble back when a resume fails after its session ended', () => {
        const ended = interviewReducer(SAMPLES['starting, resumed'], event({ type: 'ended' }))
        const late = interviewReducer(ended, {
            type: 'startFailed',
            sessionId: SESSION,
            error: 'This interview has ended.',
        })
        expect(late.turn.name).toBe('paused')
        expect(late.messages.map((m) => m.text)).toEqual(['Hello'])
        expect(late.error).toBe('This interview has ended.')
    })

    it('drops a failure from a session older than the one just stopped', () => {
        const stopped = SAMPLES.paused
        for (const type of ['replyFailed', 'startFailed'] as const) {
            expect(interviewReducer(stopped, { type, sessionId: STALE, error: 'x' })).toBe(stopped)
        }
    })
})
