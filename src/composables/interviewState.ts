// The renderer's interview state as one value and a pure reducer over it, so every
// change, and the check that drops a stale session's events and late IPC results,
// goes through one place. useInterview (interview.ts) holds it and talks to main.
import type {
    AiUsage,
    InterviewEvent,
    InterviewResume,
    InterviewTranscriptMessage,
    InterviewWorkingCopy,
    SavedInterview,
} from '../shared/ai'
import { tm } from '../i18n'

export type InterviewMessage = InterviewTranscriptMessage & { id: number }

/** The reply in progress. */
export type InterviewReply = {
    /** Its first message, so its tokens land on its own text. */
    firstMessage: number
    /** The model is writing a hidden update block, so no text is arriving. Text or a copy ends it. */
    updating: boolean
    /** The user's bubble to take back if main refuses the message; null keeps it. */
    bubbleId: number | null
}

/**
 * idle: not started. starting: main is opening a session, which also gives the
 * model the turn. replying: the model has the turn. waiting: the user has it.
 * paused: no process, but the transcript can carry on. ended: no process and
 * nothing to carry on.
 */
export type InterviewTurn =
    | { name: 'idle' }
    | {
          name: 'starting'
          sessionId: string
          reply: InterviewReply
          /** Where a failed start leaves it: a fresh one ends, a resume stays paused. */
          fallback: 'paused' | 'ended'
      }
    | { name: 'replying'; sessionId: string; reply: InterviewReply }
    | { name: 'waiting'; sessionId: string }
    | { name: 'paused'; last: StoppedSession | null }
    | { name: 'ended'; last: StoppedSession | null }

/**
 * The session a paused or ended turn stopped from. Main can end a session before the
 * call that failed on it answers, so that failure must still take its bubble back.
 */
export type StoppedSession = { sessionId: string; bubbleId: number | null }

export type InterviewTurnName = InterviewTurn['name']

/** Every move the turn may make, staying put included; the reducer throws on any other. */
export const INTERVIEW_TURN_TRANSITIONS: Record<InterviewTurnName, readonly InterviewTurnName[]> = {
    idle: ['idle', 'starting', 'paused', 'ended'],
    starting: ['starting', 'replying', 'waiting', 'paused', 'ended', 'idle'],
    replying: ['replying', 'waiting', 'paused', 'ended', 'idle'],
    waiting: ['waiting', 'replying', 'paused', 'ended', 'idle'],
    paused: ['paused', 'starting', 'ended', 'idle'],
    ended: ['ended', 'starting', 'paused', 'idle'],
}

export type InterviewState = {
    turn: InterviewTurn
    /** The transcript on disk; outlives sessions when one is resumed. */
    transcriptId: string | null
    messages: InterviewMessage[]
    nextId: number
    workingCopy: InterviewWorkingCopy | null
    /** The copy the interview started on; null when it isn't known (interviewRebase.ts). */
    startCopy: InterviewWorkingCopy | null
    /** Refs, and SUBJECT_KEY, the model changed since the user last sent something. */
    changed: ReadonlySet<string>
    error: string | null
    /** The error main said signing in again would fix; while it is `error`, the chat offers to (sc-391). */
    signInError: string | null
    /** Tokens over the whole interview, resumes included; null until the provider reports any. */
    usage: AiUsage | null
}

/** What happens to the interview: main's events, the user's actions and IPC results. */
export type InterviewAction =
    | { type: 'event'; event: InterviewEvent }
    | { type: 'start'; sessionId: string; transcriptId: string }
    | { type: 'resume'; sessionId: string; how: InterviewResume }
    | { type: 'started'; sessionId: string }
    | { type: 'startFailed'; sessionId: string; error: string }
    | { type: 'send'; text: string }
    | { type: 'replyFailed'; sessionId: string; error: string }
    | { type: 'stop' }
    | { type: 'restore'; saved: SavedInterview }
    | { type: 'reset' }
    | { type: 'edit' }
    | {
          type: 'edited'
          transcriptId: string
          workingCopy: InterviewWorkingCopy
          note: string
      }
    | { type: 'editFailed'; transcriptId: string; error: string }

export const blankInterview = (): InterviewState => ({
    turn: { name: 'idle' },
    transcriptId: null,
    messages: [],
    nextId: 0,
    workingCopy: null,
    startCopy: null,
    changed: new Set(),
    error: null,
    signInError: null,
    usage: null,
})

/** The session the turn belongs to; null when no process is running. */
export function sessionOf(turn: InterviewTurn): string | null {
    return 'sessionId' in turn ? turn.sessionId : null
}

/** The status the UI shows: to the user, starting is already replying. */
export type InterviewStatus = Exclude<InterviewTurnName, 'starting'>

export function statusOf(turn: InterviewTurn): InterviewStatus {
    return turn.name === 'starting' ? 'replying' : turn.name
}

export const replyOf = (turn: InterviewTurn) =>
    turn.name === 'starting' || turn.name === 'replying' ? turn.reply : null

function withMessage(
    state: InterviewState,
    role: InterviewMessage['role'],
    text: string,
    usage?: AiUsage,
): InterviewState {
    const message = { id: state.nextId, role, text, ...(usage && { usage }) }
    return { ...state, messages: [...state.messages, message], nextId: state.nextId + 1 }
}

/** Without a process: paused if there is a conversation to carry on. */
function stoppedTurn({ turn, messages }: InterviewState): InterviewTurn {
    const sessionId = sessionOf(turn)
    const last = sessionId ? { sessionId, bubbleId: replyOf(turn)?.bubbleId ?? null } : null
    return messages.some((m) => m.role === 'assistant')
        ? { name: 'paused', last }
        : { name: 'ended', last }
}

/**
 * The bubble a failed call on `sessionId` takes back (null for none), or undefined when
 * the failure is stale: its session is neither the live one nor the one just stopped.
 */
function failedBubble(turn: InterviewTurn, sessionId: string): number | null | undefined {
    if (sessionOf(turn) === sessionId) return replyOf(turn)?.bubbleId ?? null
    if ('last' in turn && turn.last?.sessionId === sessionId) return turn.last.bubbleId
    return undefined
}

const withoutMessage = (messages: InterviewMessage[], id: number | null) =>
    id === null ? messages : messages.filter((m) => m.id !== id)

/** The new state, with its turn checked against the table. */
function move(from: InterviewState, to: InterviewState): InterviewState {
    if (!INTERVIEW_TURN_TRANSITIONS[from.turn.name].includes(to.turn.name)) {
        throw new Error(`The interview can't go from ${from.turn.name} to ${to.turn.name}.`)
    }
    return to
}

/** A fresh reply and the state it starts from: a clean slate for errors and highlights. */
function newReply(state: InterviewState, bubbleId: number | null) {
    return {
        state: { ...state, error: null, changed: new Set<string>() },
        reply: { firstMessage: state.messages.length, updating: false, bubbleId },
    }
}

/**
 * The state after `action`. Returns `state` itself when the action does not apply,
 * a stale session's included, so a caller can tell a refusal by identity.
 */
export function interviewReducer(state: InterviewState, action: InterviewAction): InterviewState {
    const next = reduce(state, action)
    return next === state ? state : move(state, next)
}

function reduce(state: InterviewState, action: InterviewAction): InterviewState {
    const { turn } = state
    const session = sessionOf(turn)
    switch (action.type) {
        case 'event':
            if (action.event.sessionId !== session) return state
            return onEvent(state, action.event)

        case 'start': {
            if (session) return state
            const fresh = { ...blankInterview(), transcriptId: action.transcriptId }
            const { state: from, reply } = newReply(fresh, null)
            return {
                ...from,
                turn: { name: 'starting', sessionId: action.sessionId, reply, fallback: 'ended' },
            }
        }

        case 'resume': {
            if (turn.name !== 'paused' || !state.transcriptId) return state
            const text = action.how.message.trim()
            if (!text) return state
            const bubbleId = state.nextId
            const { state: from, reply } = newReply(withMessage(state, 'user', text), bubbleId)
            return {
                ...from,
                turn: { name: 'starting', sessionId: action.sessionId, reply, fallback: 'paused' },
            }
        }

        case 'started':
            if (turn.name !== 'starting' || turn.sessionId !== action.sessionId) return state
            return {
                ...state,
                turn: { name: 'replying', sessionId: turn.sessionId, reply: turn.reply },
            }

        case 'startFailed': {
            const bubbleId = failedBubble(turn, action.sessionId)
            if (bubbleId === undefined) return state
            return {
                ...state,
                messages: withoutMessage(state.messages, bubbleId),
                error: action.error,
                turn: turn.name === 'starting' ? { name: turn.fallback, last: null } : turn,
            }
        }

        case 'send': {
            const text = action.text.trim()
            if (turn.name !== 'waiting' || !text) return state
            const bubbleId = state.nextId
            const { state: from, reply } = newReply(withMessage(state, 'user', text), bubbleId)
            return { ...from, turn: { name: 'replying', sessionId: turn.sessionId, reply } }
        }

        case 'replyFailed': {
            const bubbleId = failedBubble(turn, action.sessionId)
            if (bubbleId === undefined) return state
            return {
                ...state,
                messages: withoutMessage(state.messages, bubbleId),
                error: action.error,
                turn:
                    turn.name === 'replying'
                        ? { name: 'waiting', sessionId: turn.sessionId }
                        : turn,
            }
        }

        case 'stop':
            if (!session) return state
            return { ...state, turn: stoppedTurn(state) }

        case 'restore': {
            if (session) return state
            const { saved } = action
            let restored: InterviewState = { ...blankInterview(), transcriptId: saved.id }
            for (const m of saved.messages)
                restored = withMessage(restored, m.role, m.text, m.usage)
            return {
                ...restored,
                workingCopy: saved.workingCopy,
                startCopy: saved.startCopy,
                usage: saved.usage,
                turn: stoppedTurn(restored),
            }
        }

        case 'reset':
            return blankInterview()

        case 'edit':
            if (!state.transcriptId || !state.workingCopy || replyOf(turn)) return state
            return { ...state, error: null }

        case 'edited':
            if (state.transcriptId !== action.transcriptId) return state
            return withMessage({ ...state, workingCopy: action.workingCopy }, 'note', action.note)

        case 'editFailed':
            if (state.transcriptId !== action.transcriptId) return state
            return { ...state, error: action.error }
    }
}

function withReply(state: InterviewState, patch: Partial<InterviewReply>): InterviewState {
    const { turn } = state
    if (turn.name !== 'starting' && turn.name !== 'replying') return state
    return { ...state, turn: { ...turn, reply: { ...turn.reply, ...patch } } }
}

function onEvent(state: InterviewState, event: InterviewEvent): InterviewState {
    switch (event.type) {
        case 'text': {
            const last = state.messages.at(-1)
            const appended =
                last?.role === 'assistant'
                    ? {
                          ...state,
                          messages: [
                              ...state.messages.slice(0, -1),
                              { ...last, text: last.text + event.text },
                          ],
                      }
                    : withMessage(state, 'assistant', event.text)
            return withReply(appended, { updating: false })
        }
        case 'updating':
            return withReply(state, { updating: true })
        case 'turnEnd': {
            const { turn } = state
            if (turn.name !== 'starting' && turn.name !== 'replying') return state
            const last = state.messages.at(-1)
            const messages =
                event.usage &&
                last?.role === 'assistant' &&
                state.messages.length > turn.reply.firstMessage
                    ? [...state.messages.slice(0, -1), { ...last, usage: event.usage }]
                    : state.messages
            return { ...state, messages, turn: { name: 'waiting', sessionId: turn.sessionId } }
        }
        case 'usage':
            return { ...state, usage: event.usage }
        case 'workingCopy':
            return withReply(
                {
                    ...state,
                    workingCopy: event.workingCopy,
                    // A session's first copy is what it read, before any change.
                    startCopy: state.workingCopy ? state.startCopy : event.workingCopy,
                    changed: event.changed.length
                        ? new Set([...state.changed, ...event.changed])
                        : state.changed,
                },
                { updating: false },
            )
        case 'error': {
            const error = tm(event.message)
            return { ...state, error, signInError: event.signIn ? error : null }
        }
        case 'ended':
            return { ...state, turn: stoppedTurn(state) }
    }
}
