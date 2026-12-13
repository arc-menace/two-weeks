// The resume chat's renderer state (the question chat's too, which reuses it) as one
// value and a pure reducer over it, like interviewState.ts: every change, and the check
// that drops a stale session's events and late IPC results, goes through one place.
// createResumeChat (resumeChat.ts) holds it and does the IPC, buffer writes and timer.
// Edits held for review (sc-291) are steps over the proposal in resumeChatReview.ts.
import type { AiUsage } from '../shared/ai'
import { tm } from '../i18n'
import {
    rejectNote,
    undoNote,
    type RejectedEdits,
    type ResumeChatEvent,
    type ResumeChatMessage,
    type SavedChatReview,
} from '../shared/resumeChat'
import type { Hunk } from './editProposal'
import {
    acceptHunkIn,
    CHAT_FILES,
    hasEdits,
    leavesStale,
    outcomeOf,
    proposeEdit,
    rejectHunkIn,
    settleProposal,
    withoutStaleIn,
    type ChatProposal,
    type ReviewOutcome,
} from './resumeChatReview'

export type ResumeChatChange = { before: string; after: string }

/**
 * What a reply changed, before and after, with `\n` line ends: the document
 * (the same text twice when only the style changed) and the look file if it did.
 * `review` is set when the edits went to a proposal rather than the buffers (sc-291).
 */
export type ResumeChatEdit = ResumeChatChange & {
    style?: ResumeChatChange
    undone: boolean
    review?: ReviewOutcome | 'pending'
}

export type ResumeChatBubble = ResumeChatMessage & {
    id: number
    usage?: AiUsage
    /** How long an assistant reply took. */
    seconds?: number
    edit?: ResumeChatEdit
}

/** A file a reply can edit. */
export type ChatFile = 'document' | 'style'

/** The buffers as they read now; `style` is null while the Style tab isn't open. */
export type ChatFiles = { document: string; style: string | null }

/** What the model is doing: one value, since it can only be one of them at a time. */
export type ChatActivity = 'thinking' | 'editing' | 'checking'

/** The reply in progress. */
export type ChatReply = {
    /** Its first message, so text lands on a bubble of its own. */
    firstMessage: number
    /** The user's bubble to take back if main refuses the message. */
    bubbleId: number
    activity: ChatActivity
    /** Date.now() when it was asked for, for its time. */
    startedAt: number
    /** The files as main has them; an edit lands only on a buffer that still matches. */
    expected: ChatFiles
    /** Each file before the reply's first edit and after its latest. */
    changes: Partial<Record<ChatFile, ResumeChatChange>>
    /** The message whose undo this one reports, untold again if main refuses it. */
    undid: number | null
    /** The edits go to a proposal for review rather than into the buffers (sc-291). */
    review: boolean
    /** The rejection this one reports, untold again if main refuses it. */
    rejected: RejectedEdits | null
    /** The proposal as the reply found it, which review shows until the reply ends, so its edits don't arrive in pieces. */
    shown: ChatProposal | null
}

/**
 * idle: nothing said and no session. starting: main is opening a session, which also
 * gives the model the turn. replying: the model has the turn. waiting: the user has it.
 * stopped: no session, but the next message carries the chat on.
 */
export type ChatTurn =
    | { name: 'idle'; last: StoppedChatSession | null }
    | { name: 'starting'; sessionId: string; reply: ChatReply }
    | { name: 'replying'; sessionId: string; reply: ChatReply }
    | { name: 'waiting'; sessionId: string }
    | { name: 'stopped'; last: StoppedChatSession | null }

/**
 * The session an idle or stopped turn stopped from. Main can end a session before the
 * call that failed on it answers, so that failure must still take its bubble back.
 */
export type StoppedChatSession = {
    sessionId: string
    bubbleId: number | null
    undid: number | null
    rejected: RejectedEdits | null
}

export type ChatTurnName = ChatTurn['name']

/** Every move the turn may make, staying put included; the reducer throws on any other. */
export const CHAT_TURN_TRANSITIONS: Record<ChatTurnName, readonly ChatTurnName[]> = {
    idle: ['idle', 'starting', 'stopped'],
    starting: ['starting', 'replying', 'waiting', 'stopped', 'idle'],
    replying: ['replying', 'waiting', 'stopped', 'idle'],
    waiting: ['waiting', 'replying', 'stopped', 'idle'],
    stopped: ['stopped', 'starting', 'idle'],
}

export type ChatState = {
    turn: ChatTurn
    messages: ResumeChatBubble[]
    nextId: number
    error: string | null
    /** The error main said signing in again would fix; while it is `error`, the chat offers to (sc-391). */
    signInError: string | null
    /** Tokens over the running session; null until the provider reports any. */
    usage: AiUsage | null
    /** The message whose edits "Undo changes" can still take back. */
    undoableId: number | null
    /** The message whose edits the user undid and the model hasn't been told about. */
    untoldUndo: number | null
    /** Edits held for review (sc-291); the buffers are untouched until they are accepted. */
    proposal: ChatProposal | null
    /** A finished review rejected edits the model hasn't been told about. */
    untoldReject: RejectedEdits | null
}

/** What happens to the chat: main's events, the user's actions and IPC results. */
export type ChatAction =
    | {
          type: 'event'
          event: ResumeChatEvent
          now: number
          /** For a document or style event: its buffer now, and what to say if it moved on. */
          landing?: { current: string | null; skipped: string }
      }
    | {
          type: 'send'
          sessionId: string
          message: string
          /** The files the model is sent: a pending proposal's text, else the buffer. */
          files: ChatFiles
          now: number
          /** The reply's edits go to review (sc-291); a pending proposal is refined there whatever this says. */
          review?: boolean
      }
    | { type: 'started'; sessionId: string }
    | { type: 'startFailed'; sessionId: string; error: string }
    | { type: 'replyFailed'; sessionId: string; error: string }
    | { type: 'stop'; now: number }
    /** `review`: edits the chat left waiting for review, restored with it. */
    | { type: 'restore'; messages: ResumeChatMessage[]; review?: SavedChatReview | null }
    | { type: 'reset' }
    | { type: 'buffer'; files: ChatFiles }
    | { type: 'undo'; id: number }
    /** Something outside a reply went wrong for the chat, like edits held while away that couldn't land. */
    | { type: 'notice'; error: string }
    /** Review (sc-291): `files` are the buffers now, which a hunk is read against. */
    | { type: 'acceptHunk' | 'rejectHunk'; file: ChatFile; hunk: Hunk; files: ChatFiles }
    | { type: 'acceptAll' | 'rejectAll' | 'dropStale'; files: ChatFiles }

export const blankChat = (): ChatState => ({
    turn: { name: 'idle', last: null },
    messages: [],
    nextId: 0,
    error: null,
    signInError: null,
    usage: null,
    undoableId: null,
    untoldUndo: null,
    proposal: null,
    untoldReject: null,
})

/** The session the turn belongs to; null when none is running. */
export function chatSessionOf(turn: ChatTurn): string | null {
    return 'sessionId' in turn ? turn.sessionId : null
}

export const chatReplyOf = (turn: ChatTurn) =>
    turn.name === 'starting' || turn.name === 'replying' ? turn.reply : null

/** The proposal to show for review: while a reply runs, the one it started from (sc-291). */
export function shownProposalOf(state: ChatState) {
    const reply = chatReplyOf(state.turn)
    return reply ? reply.shown : state.proposal
}

/**
 * idle: nothing said yet. replying: the model has the turn. waiting: the user
 * has it. stopped: no session, but the next message carries the chat on.
 */
export type ResumeChatStatus = Exclude<ChatTurnName, 'starting'>

/** To the user, starting is already replying. */
export function chatStatusOf(turn: ChatTurn): ResumeChatStatus {
    return turn.name === 'starting' ? 'replying' : turn.name
}

/** Whether `next` took the edit to `file` that `prev` was sent, so the caller writes it. */
export function editLanded(prev: ChatState, next: ChatState, file: ChatFile) {
    const after = chatReplyOf(next.turn)?.changes[file]
    return !!after && after !== chatReplyOf(prev.turn)?.changes[file]
}

function withMessage(state: ChatState, role: ResumeChatBubble['role'], text: string): ChatState {
    const message = { id: state.nextId, role, text }
    return { ...state, messages: [...state.messages, message], nextId: state.nextId + 1 }
}

const withoutMessage = (messages: ResumeChatBubble[], id: number | null) =>
    id === null ? messages : messages.filter((m) => m.id !== id)

/** Whether the files, the style too if the edit changed it, read as they did `when`. */
function filesAt(edit: ResumeChatEdit, when: 'before' | 'after', files: ChatFiles) {
    if (files.document !== edit[when]) return false
    return !edit.style || files.style === edit.style[when]
}

/** The reply's changes as an undoable edit; null when they cancelled out. */
function editOf(reply: ChatReply): ResumeChatEdit | null {
    const changed = (c?: ResumeChatChange) => !!c && c.before !== c.after
    const { document, style } = reply.changes
    if (!changed(document) && !changed(style)) return null
    const text = reply.expected.document
    return {
        ...(document ?? { before: text, after: text }),
        ...(changed(style) && { style }),
        undone: false,
    }
}

/** The messages with the reply in progress closed: its time, tokens and edits on its bubble. */
function finishReply(state: ChatState, now: number, usage?: AiUsage): ChatState {
    const reply = chatReplyOf(state.turn)
    if (!reply) return state
    const last = state.messages.at(-1)
    const shown = state.messages.length > reply.firstMessage && last?.role === 'assistant'
    if (!shown && !reply.changes.document && !reply.changes.style) return state
    const withReply = shown ? state : withMessage(state, 'assistant', '')
    const bubble = withReply.messages.at(-1)!
    const edit = editOf(reply)
    // A reviewed reply's edits are the proposal's, whose Accept all and Reject all move to this bubble.
    const reviewed = edit && reply.review && withReply.proposal
    const closed: ResumeChatBubble = {
        ...bubble,
        seconds: Math.round((now - reply.startedAt) / 1000),
        ...(usage && { usage }),
        ...(edit && { edit: reviewed ? { ...edit, review: 'pending' } : edit }),
    }
    const proposal = reviewed
        ? { ...reviewed, messageIds: [...reviewed.messageIds, bubble.id] }
        : withReply.proposal
    return { ...withReply, proposal, messages: [...withReply.messages.slice(0, -1), closed] }
}

/** Without a session: stopped if there is a conversation to carry on. */
function noSession(
    { messages }: ChatState,
    last: StoppedChatSession | null,
): Extract<ChatTurn, { name: 'idle' | 'stopped' }> {
    return messages.length ? { name: 'stopped', last } : { name: 'idle', last }
}

/** The stopped session's bubble and undo, for a failure that lands after it. */
function lastOf(turn: ChatTurn): StoppedChatSession | null {
    const sessionId = chatSessionOf(turn)
    if (!sessionId) return null
    const reply = chatReplyOf(turn)
    return {
        sessionId,
        bubbleId: reply?.bubbleId ?? null,
        undid: reply?.undid ?? null,
        rejected: reply?.rejected ?? null,
    }
}

/** Ends the session, keeping what the reply in progress had said and edited. */
function stopped(state: ChatState, now: number): ChatState {
    const finished = finishReply(state, now)
    return { ...finished, turn: noSession(finished, lastOf(state.turn)) }
}

/**
 * What a failed call on `sessionId` takes back, or undefined when the failure is stale:
 * its session is neither the live one nor the one just stopped.
 */
function failed(turn: ChatTurn, sessionId: string) {
    if (chatSessionOf(turn) === sessionId) {
        const reply = chatReplyOf(turn)
        return {
            bubbleId: reply?.bubbleId ?? null,
            undid: reply?.undid ?? null,
            rejected: reply?.rejected ?? null,
        }
    }
    if ('last' in turn && turn.last?.sessionId === sessionId) return turn.last
    return undefined
}

function markUndone(state: ChatState, id: number): ChatState {
    const messages = state.messages.map((m) =>
        m.id === id && m.edit ? { ...m, edit: { ...m.edit, undone: true } } : m,
    )
    return withMessage({ ...state, messages, untoldUndo: id, undoableId: null }, 'note', undoNote())
}

const lastEdit = (messages: ResumeChatBubble[]) => messages.findLast((m) => m.edit)

/**
 * The review over: its replies read how it went, and a rejection the model hasn't heard of
 * (`untold`; a refining message already told it of earlier ones) waits to be told with a note.
 */
function endReview(state: ChatState, outcome: ReviewOutcome, untold: boolean): ChatState {
    const ids = new Set(state.proposal?.messageIds)
    const messages = state.messages.map((m) =>
        ids.has(m.id) && m.edit ? { ...m, edit: { ...m.edit, review: outcome } } : m,
    )
    const ended = { ...state, messages, proposal: null }
    if (outcome === 'accepted' || !untold) return ended
    const rejected = outcome === 'rejected' ? 'all' : 'some'
    return withMessage({ ...ended, untoldReject: rejected }, 'note', rejectNote(rejected))
}

/** The state with its proposal settled against `files`, ending the review when nothing is left. */
function settled(state: ChatState, proposal: ChatProposal, files: ChatFiles): ChatState {
    const next = settleProposal(proposal, files)
    if (next === state.proposal) return state
    return hasEdits(next)
        ? { ...state, proposal: next }
        : endReview({ ...state, proposal: next }, outcomeOf(next), next.untold)
}

/** A review step, refused while the model has the turn: the proposal is what it is editing. */
function review(
    state: ChatState,
    action: Extract<ChatAction, { files: ChatFiles; type: ReviewStep }>,
) {
    const { proposal } = state
    if (!proposal || chatReplyOf(state.turn)) return state
    const { files } = action
    switch (action.type) {
        case 'acceptHunk': {
            const next = acceptHunkIn(proposal, action.file, action.hunk, files[action.file])
            return next === proposal ? state : { ...state, proposal: next }
        }
        case 'rejectHunk': {
            const next = rejectHunkIn(proposal, action.file, action.hunk, files[action.file])
            return next === proposal ? state : settled(state, next, files)
        }
        case 'acceptAll': {
            // A stale hunk, or one for a Style tab that closed, is left out.
            const gone = CHAT_FILES.some((f) => proposal.files[f] && files[f] === null)
            const leftOut = leavesStale(proposal) || gone
            const outcome = outcomeOf({ accepted: true, rejected: proposal.rejected || leftOut })
            return endReview(state, outcome, proposal.untold || leftOut)
        }
        case 'rejectAll':
            return endReview(state, outcomeOf({ ...proposal, rejected: true }), true)
        case 'dropStale': {
            const next = withoutStaleIn(proposal, files)
            return next === proposal ? state : settled(state, next, files)
        }
    }
}

type ReviewStep = 'acceptHunk' | 'rejectHunk' | 'acceptAll' | 'rejectAll' | 'dropStale'

/**
 * The restored chat with its saved review, which its last reply answers for, as the reply
 * that made it did; the buffers are lined up with it by the next `buffer`.
 */
function withReview(state: ChatState, review?: SavedChatReview | null): ChatState {
    if (!review) return state
    const reply = state.messages.findLast((m) => m.role === 'assistant')
    const proposal: ChatProposal = { ...review, messageIds: reply ? [reply.id] : [] }
    if (!hasEdits(proposal)) return state
    if (!reply) return { ...state, proposal }
    const { document, style } = review.files
    const edit: ResumeChatEdit = {
        ...(document ? { before: document.base, after: document.text } : { before: '', after: '' }),
        ...(style && { style: { before: style.base, after: style.text } }),
        undone: false,
        review: 'pending',
    }
    const messages = state.messages.map((m) => (m === reply ? { ...m, edit } : m))
    return { ...state, messages, proposal }
}

/** The new state, with its turn checked against the table. */
function move(from: ChatState, to: ChatState): ChatState {
    if (!CHAT_TURN_TRANSITIONS[from.turn.name].includes(to.turn.name)) {
        throw new Error(`The chat can't go from ${from.turn.name} to ${to.turn.name}.`)
    }
    return to
}

/**
 * The state after `action`. Returns `state` itself when the action does not apply,
 * a stale session's included, so a caller can tell a refusal by identity.
 */
export function chatReducer(state: ChatState, action: ChatAction): ChatState {
    const next = reduce(state, action)
    return next === state ? state : move(state, next)
}

function reduce(state: ChatState, action: ChatAction): ChatState {
    const { turn } = state
    const session = chatSessionOf(turn)
    switch (action.type) {
        case 'event':
            if (action.event.sessionId !== session) return state
            return onEvent(state, action)

        case 'send': {
            const message = action.message.trim()
            if (chatReplyOf(turn) || !message) return state
            if (session && session !== action.sessionId) return state
            // The undo to report, unless the user has since put the edits back.
            const untold = state.messages.find((m) => m.id === state.untoldUndo)?.edit
            const undid =
                untold && !filesAt(untold, 'after', action.files) ? state.untoldUndo : null
            const { proposal } = state
            // Refining a proposal whose hunks were rejected says so, as the end of a review would have.
            const refined = proposal?.untold
                ? withMessage(
                      { ...state, proposal: { ...proposal, untold: false } },
                      'note',
                      rejectNote('some'),
                  )
                : state
            const withBubble = withMessage(refined, 'user', message)
            const reply: ChatReply = {
                firstMessage: withBubble.messages.length,
                bubbleId: withBubble.nextId - 1,
                activity: 'thinking',
                startedAt: action.now,
                expected: action.files,
                changes: {},
                undid,
                review: !!action.review || !!proposal,
                rejected: proposal?.untold ? 'some' : state.untoldReject,
                shown: refined.proposal,
            }
            return {
                ...withBubble,
                error: null,
                untoldUndo: null,
                untoldReject: null,
                usage: session ? state.usage : null,
                turn: {
                    name: session ? 'replying' : 'starting',
                    sessionId: action.sessionId,
                    reply,
                },
            }
        }

        case 'started':
            if (turn.name !== 'starting' || turn.sessionId !== action.sessionId) return state
            return { ...state, turn: { ...turn, name: 'replying' } }

        case 'startFailed':
        case 'replyFailed': {
            const lost = failed(turn, action.sessionId)
            if (!lost) return state
            const taken = {
                ...state,
                messages: withoutMessage(state.messages, lost.bubbleId),
                error: action.error,
                untoldUndo: lost.undid ?? state.untoldUndo,
                untoldReject: lost.rejected ?? state.untoldReject,
            }
            // A refused message to a live session gives the turn back; a refused start has none.
            const live = session === action.sessionId
            if (live && action.type === 'replyFailed') {
                return turn.name === 'replying'
                    ? { ...taken, turn: { name: 'waiting', sessionId: turn.sessionId } }
                    : taken
            }
            return { ...taken, turn: noSession(taken, null) }
        }

        case 'stop':
            if (!session) return state
            return stopped(state, action.now)

        case 'restore':
            if (turn.name !== 'idle' || state.messages.length || !action.messages.length) {
                return state
            }
            return withReview(
                {
                    ...action.messages.reduce(
                        (s, { role, text }) => withMessage(s, role, text),
                        state,
                    ),
                    turn: { name: 'stopped', last: null },
                },
                action.review,
            )

        case 'reset':
            return blankChat()

        case 'buffer': {
            // A buffer that moved under a proposal is lined up again once the model is done with it.
            const reviewed =
                state.proposal && !chatReplyOf(turn)
                    ? settled(state, state.proposal, action.files)
                    : state
            // Reviewed edits have no undo of their own: accepting one is an editor undo step.
            const last = lastEdit(reviewed.messages)
            if (last?.edit?.review) {
                return reviewed.undoableId === null ? reviewed : { ...reviewed, undoableId: null }
            }
            let next = reviewed
            // The editors' own undo took the edits back: the same as the button.
            if (
                last?.edit &&
                !last.edit.undone &&
                !chatReplyOf(turn) &&
                filesAt(last.edit, 'before', action.files)
            ) {
                next = markUndone(reviewed, last.id)
            }
            const edit = last && next.messages.find((m) => m.id === last.id)?.edit
            const undoableId =
                last && edit && !edit.undone && filesAt(edit, 'after', action.files)
                    ? last.id
                    : null
            return undoableId === next.undoableId ? next : { ...next, undoableId }
        }

        case 'notice':
            return { ...state, error: action.error }

        case 'acceptHunk':
        case 'rejectHunk':
        case 'acceptAll':
        case 'rejectAll':
        case 'dropStale':
            return review(state, action)

        case 'undo': {
            const edit = state.messages.find((m) => m.id === action.id)?.edit
            if (!edit || state.undoableId !== action.id || chatReplyOf(turn)) return state
            return markUndone(state, action.id)
        }
    }
}

function withReply(state: ChatState, patch: Partial<ChatReply>): ChatState {
    const { turn } = state
    if (turn.name !== 'starting' && turn.name !== 'replying') return state
    return { ...state, turn: { ...turn, reply: { ...turn.reply, ...patch } } }
}

function onEvent(state: ChatState, action: Extract<ChatAction, { type: 'event' }>): ChatState {
    const { event } = action
    const reply = chatReplyOf(state.turn)
    switch (event.type) {
        case 'text': {
            if (!reply) return state
            const last = state.messages.at(-1)
            const appended =
                last?.role === 'assistant' && state.messages.length > reply.firstMessage
                    ? {
                          ...state,
                          messages: [
                              ...state.messages.slice(0, -1),
                              { ...last, text: last.text + event.text },
                          ],
                      }
                    : withMessage(state, 'assistant', event.text)
            return withReply(appended, { activity: 'thinking' })
        }
        case 'editing':
            return withReply(state, { activity: 'editing' })
        case 'checking':
            return withReply(state, { activity: 'checking' })
        case 'document':
        case 'style': {
            if (!reply) return state
            const { current, skipped } = action.landing ?? { current: null, skipped: '' }
            const sent = reply.expected[event.type]
            // Directly: the buffer moved on without main, or closed, and writing would drop that change.
            // In review it lands in the proposal, lined up with a moved buffer once the reply ends.
            if (current === null || sent === null || (!reply.review && current !== sent)) {
                return withReply({ ...state, error: skipped }, { activity: 'thinking' })
            }
            const proposed = reply.review
                ? { ...state, proposal: proposeEdit(state.proposal, event.type, sent, event.text) }
                : state
            const before = reply.changes[event.type]?.before ?? sent
            return withReply(proposed, {
                activity: 'thinking',
                expected: { ...reply.expected, [event.type]: event.text },
                changes: { ...reply.changes, [event.type]: { before, after: event.text } },
            })
        }
        case 'checked':
            return state.proposal
                ? { ...state, proposal: { ...state.proposal, pages: event.pages } }
                : state
        case 'usage':
            return { ...state, usage: event.usage }
        case 'turnEnd': {
            if (!reply) return state
            const finished = finishReply(state, action.now, event.usage)
            return { ...finished, turn: { name: 'waiting', sessionId: event.sessionId } }
        }
        case 'error': {
            const error = tm(event.message)
            const errored = { ...state, error, signInError: event.signIn ? error : null }
            // Any later event means the check is over.
            return reply?.activity === 'checking'
                ? withReply(errored, { activity: 'thinking' })
                : errored
        }
        case 'ended':
            return stopped(state, action.now)
    }
}
