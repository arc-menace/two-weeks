// Renderer-side state for the AI chat under one open document (sc-292): the
// conversation as the user sees it, whose turn it is, and the edits each reply
// made, so one can be undone. The session runs in main, which applies the
// model's edits to the text it was sent and hands the result back; this puts
// it in the editor's buffer, and a style edit in the Style tab's buffer, or with
// review on holds it as a proposal until the user accepts it (sc-291). Not tied to a component, so a chat outlives its
// panel being hidden: whoever makes one calls dispose(). Every change to state is an
// action folded by chatReducer (resumeChatState.ts); this only does IPC, writes and the timer.
import { computed, ref, shallowRef } from 'vue'
import {
    RECOMMENDED_LIVE_CHATS,
    type ChatTranscriptKind,
    type ResumeChatEvent,
    type ResumeChatMessage,
    type ResumeChatStyle,
    type ResumeChatTurn,
    type SavedChatReview,
} from '../shared/resumeChat'
import { ipcErrorMessage } from './ipcError'
import {
    blankChat,
    chatReducer,
    chatReplyOf,
    chatSessionOf,
    chatStatusOf,
    editLanded,
    shownProposalOf,
    type ChatAction,
    type ChatFile,
    type ChatFiles,
} from './resumeChatState'
import { acceptedTexts, withProposal, type ChatProposal } from './resumeChatReview'
import type { Hunk } from './editProposal'
import { t, type MessageKey } from '../i18n'

export type {
    ChatFile,
    ChatFiles,
    ResumeChatBubble,
    ResumeChatChange,
    ResumeChatEdit,
    ResumeChatStatus,
} from './resumeChatState'
export type { ChatProposal, ProposedFile, ReviewOutcome } from './resumeChatReview'

export type ResumeChatApi = Pick<
    Window['api'],
    'startResumeChat' | 'sendResumeChatMessage' | 'stopResumeChat' | 'onResumeChatEvent'
>

export type WriteHow = {
    /** The text takes in edits the user accepted in review, written line by line (sc-291). */
    accepted?: boolean
    /** A new resume's first draft: the document being made, not an edit to one, for usage. */
    draft?: boolean
    /** The text from before a reply's edits, put back by the chat's Undo. */
    undo?: boolean
}

/** How a chat reaches its document's buffers; `attach` swaps them when the page comes back (sc-427). */
export type ChatAccess = {
    /** The document now: its path, its buffer with `\n` line ends, and the application it is linked to. */
    read: () => { path: string; text: string; trackerId: string | null }
    /** Puts `text` in the buffer as one undo step. */
    write: (text: string, how?: WriteHow) => void
    /** Saves the buffer, as Save does; run once accepted edits are in it. */
    save?: () => void
    /** The document's look file, through its Style tab's buffer. Without it the AI can't edit the style. */
    style?: ResumeChatStyleAccess
}

export type ResumeChatOptions = ChatAccess & {
    api?: ResumeChatApi
    /** Whether the window has focus, for the tab's dot. */
    focused?: () => boolean
    /** The model and thinking level a session starting now would run. A change restarts the session. */
    runLabel?: () => string
    /** Shown when the buffer moved on during a reply, so its edits were skipped. */
    editsSkipped?: MessageKey
    /** The conversation main saved (sc-298); without it the chat starts empty. */
    saved?: SavedChat
    /**
     * Whether a reply sent now holds its edits for review instead of writing them (sc-291);
     * read at each message. Without it edits go straight into the buffers.
     */
    review?: () => boolean
}

/** What a chat finds saved: its conversation, and the edits it left waiting for review. */
export type SavedChatState = { messages: ResumeChatMessage[]; review: SavedChatReview | null }

/** A chat's saved conversation: main writes it, the renderer only reads and forgets it. */
export type SavedChat = {
    /** `text` is the document as the chat reads it, which may hold the key. */
    load: (text: string) => Promise<SavedChatState>
    /** "New chat": the saved conversation goes too, its review with it. */
    forget: (text: string) => Promise<void>
    /** Keeps the edits waiting for review, null once it is over; the renderer writes these, as only it holds them. */
    saveReview?: (text: string, review: SavedChatReview | null) => Promise<void>
}

export type SavedChatApi = Pick<
    Window['api'],
    'getChatTranscript' | 'deleteChatTranscript' | 'getChatReview' | 'saveChatReview'
>

/** The chats opened since the app started, by kind and key. */
const openedThisRun = new Set<string>()

const NOTHING_SAVED: SavedChatState = { messages: [], review: null }

/**
 * The saved conversation under `key(text)`, read when asked so a changed id is followed; null
 * keeps none. From the chat's own text rather than a buffer, which a kept chat outlives (sc-427).
 * A chat's first open since the app started brings it back only with edits waiting for review,
 * which exist nowhere else, and otherwise forgets it, so a restart starts a new chat; reopening
 * its tab later carries it on. `opened` is for tests.
 */
export function savedChat(
    kind: ChatTranscriptKind,
    key: (text: string) => string | null,
    api: SavedChatApi = window.api,
    opened: Set<string> = openedThisRun,
): SavedChat {
    return {
        load: async (text) => {
            const k = key(text)
            if (!k) return NOTHING_SAVED
            const restarted = !opened.has(`${kind}:${k}`)
            opened.add(`${kind}:${k}`)
            // A review that can't be read is lost, not the conversation with it.
            const review = await api.getChatReview(kind, k).catch(() => null)
            if (restarted && !review) {
                await api.deleteChatTranscript(kind, k)
                return NOTHING_SAVED
            }
            return { messages: await api.getChatTranscript(kind, k), review }
        },
        forget: async (text) => {
            const k = key(text)
            if (k) await api.deleteChatTranscript(kind, k)
        },
        saveReview: async (text, review) => {
            const k = key(text)
            if (k) await api.saveChatReview(kind, k, review)
        },
    }
}

/** What of a proposal outlives a restart: not the replies it came from, whose bubbles don't. */
const savedReviewOf = (proposal: ChatProposal | null): SavedChatReview | null =>
    proposal && {
        files: proposal.files,
        accepted: proposal.accepted,
        rejected: proposal.rejected,
        untold: proposal.untold,
        pages: proposal.pages,
    }

export type ResumeChatStyleAccess = {
    /** Opens the buffer if it isn't, and gives its text; null when the file can't be read. */
    prepare: () => Promise<ResumeChatStyle | null>
    /** The buffer's text now, with `\n` line ends; null while it isn't open. */
    read: () => string | null
    /** Puts `text` in the buffer as one undo step and shows the Style tab. */
    write: (text: string, how?: WriteHow) => void
    /** Saves the buffer, as Save does; run once accepted edits are in it. */
    save?: () => void
    /** Shows the Style tab, where edits proposed for review are (sc-291). */
    show?: () => void
}

/** How a chat panel words its subject (sc-429); the resume chat's own when left out. */
export type ChatWording = {
    placeholder: string
    /** An undo button's title while the reply's edits can be taken back. */
    undoTitle: string
    /** Its title once the subject has changed since the reply. */
    changedTitle: string
    editing: string
    checking: string
    /** What a reply's edit line says; the resume chat words it by what changed. */
    edited?: string
}

/** A one-click message, such as "Tailor Resume". */
export type ChatQuickAction = { label: string; message: string }

/** What a parked chat holds: the buffers as they read when the page left, and edits since. */
type Parked = {
    doc: ReturnType<ChatAccess['read']>
    style: string | null
    pending: Partial<Record<ChatFile, { text: string; how?: WriteHow }>>
}

export const EDITS_SKIPPED: MessageKey = 'composables.resumeChat.editsSkipped'
export const STYLE_EDITS_SKIPPED: MessageKey = 'composables.resumeChat.styleEditsSkipped'

export function createResumeChat({
    api = window.api,
    read,
    write,
    save,
    focused = () => document.hasFocus(),
    runLabel = () => '',
    style,
    editsSkipped = EDITS_SKIPPED,
    saved,
    review = () => false,
}: ResumeChatOptions) {
    const state = shallowRef(blankChat())
    /** Every session this conversation has run in, for the dev trace. Not the reducer's: nothing turns on it. */
    const sessionIds = ref<string[]>([])
    /** Seconds the reply in progress has taken. */
    const elapsed = ref(0)
    /** A reply finished while the window was unfocused, and hasn't been seen. */
    const unseen = ref(false)
    /**
     * The user's live chats when this one's session started, if that was past the
     * recommended number (sc-290); cleared by the next message. A warning, never a refusal.
     */
    const crowded = ref<number | null>(null)

    let access: ChatAccess = { read, write, save, style }
    /** Set while no page shows the chat (sc-427): its buffers are gone, so edits wait here. */
    let parked: Parked | null = null

    let unsubscribe: (() => void) | null = null
    /** `runLabel` when the running session started. */
    let startedWith = ''
    /** The reply under way writes a new resume's first draft. */
    let drafting = false
    let timer: ReturnType<typeof setInterval> | undefined
    /** "New chat" was pressed, so a saved conversation that loads after is ignored. */
    let cleared = false
    /** The saved chat's load or "New chat"'s delete; a message waits for it. */
    let settling: Promise<void> | null = null

    function settle(work: Promise<unknown>) {
        const done: Promise<void> = work
            .then(
                () => {},
                () => {},
            )
            .finally(() => {
                if (settling === done) settling = null
            })
        settling = done
        return done
    }

    const files = (): ChatFiles => ({
        document: access.read().text,
        style: access.style?.read() ?? null,
    })

    /** False when the action did not apply, so the caller skips what follows it. */
    function dispatch(action: ChatAction) {
        const prev = state.value
        const next = chatReducer(prev, action)
        if (next === prev) return false
        state.value = next
        const before = chatReplyOf(prev.turn)
        const after = chatReplyOf(next.turn)
        if (after && after.startedAt !== before?.startedAt) startTimer(after.startedAt)
        if (before && !after) replyClosed(action)
        if (next.proposal !== prev.proposal) saveReview(next.proposal)
        // With no session left, nothing more should arrive from main.
        if (!chatSessionOf(next.turn)) {
            unsubscribe?.()
            unsubscribe = null
        }
        return true
    }

    function saveReview(proposal: ChatProposal | null) {
        saved
            ?.saveReview?.(access.read().text, savedReviewOf(proposal))
            .catch((err: unknown) =>
                console.warn('[chat] could not save the edits for review:', err),
            )
    }

    function startTimer(startedAt: number) {
        elapsed.value = 0
        clearInterval(timer)
        // From the clock, since timers are throttled while the window is hidden.
        timer = setInterval(
            () => (elapsed.value = Math.round((Date.now() - startedAt) / 1000)),
            1000,
        )
    }

    function replyClosed(action: ChatAction) {
        clearInterval(timer)
        // A reply main ended, cut short by the process dying included, is one the user hasn't seen.
        if (action.type === 'event' && (!focused() || parked)) unseen.value = true
        bufferChanged()
        // Nothing shows it, so the session needn't hold a CLI; the next message carries the chat on.
        if (parked) queueMicrotask(() => void stop())
    }

    function onEvent(event: ResumeChatEvent) {
        const now = Date.now()
        if (event.type !== 'document' && event.type !== 'style') {
            dispatch({ type: 'event', event, now })
            return
        }
        const prev = state.value
        const landing =
            event.type === 'document'
                ? { current: access.read().text, skipped: t(editsSkipped) }
                : { current: access.style?.read() ?? null, skipped: t(STYLE_EDITS_SKIPPED) }
        if (!dispatch({ type: 'event', event, now, landing })) return
        if (!editLanded(prev, state.value, event.type)) return
        if (chatReplyOf(state.value.turn)?.review) {
            // Shown where it can be reviewed, as a direct style edit opens its tab.
            if (event.type === 'style' && !prev.proposal?.files.style) access.style?.show?.()
            return
        }
        writeFile(event.type, event.text, { draft: drafting })
    }

    function writeFile(file: ChatFile, text: string, how?: WriteHow) {
        if (file === 'document') access.write(text, how)
        else access.style?.write(text, how)
    }

    /** Accepting edits saves the file they went into, so review doesn't leave a second step. */
    function writeAccepted(file: ChatFile, text: string) {
        writeFile(file, text, { accepted: true })
        if (file === 'document') access.save?.()
        else access.style?.save?.()
    }

    /** Call when the buffer changes: an edit can be undone only while the buffer is as the reply left it. */
    function bufferChanged() {
        dispatch({ type: 'buffer', files: files() })
    }

    /**
     * Sends a message, starting a session when none is running. False if main
     * refused it; the bubble is removed so the caller can restore the text.
     * `shorten` asks main to hold the reply to the document's page limit (sc-294).
     * `direct` writes this reply's edits straight in whatever the review setting (sc-291), as a
     * new resume's build does; a message while edits wait for review still refines them.
     */
    async function send(text: string, { shorten = false, direct = false } = {}): Promise<boolean> {
        const message = text.trim()
        if (chatReplyOf(state.value.turn) || !message) return false
        crowded.value = null
        // A session started before the load would save over the kept chat, or after an unfinished
        // "New chat" have its file deleted.
        if (settling) await settling
        // Opened first, so the model sees the style as the user has it and its edits have a buffer.
        const { style } = access
        const look = style ? await style.prepare() : null
        // Another send may have gone while this waited.
        if (chatReplyOf(state.value.turn)) return false
        // A session keeps the model it started with, so a new pick takes a new one,
        // which is sent the conversation so far.
        if (chatSessionOf(state.value.turn) && runLabel() !== startedWith) await stop()
        const doc = access.read()
        // A message refines a pending proposal: the model works from it, less the edits that can't be accepted.
        if (state.value.proposal) dispatch({ type: 'dropStale', files: files() })
        const proposed = withProposal(state.value.proposal, {
            document: doc.text,
            style: look?.text ?? null,
        })
        const sentLook = look && { ...look, text: proposed.style ?? look.text }
        const history = state.value.messages
            .filter((m) => m.text.trim())
            .map(({ role, text }) => ({ role, text }))
        const live = chatSessionOf(state.value.turn)
        const id = live ?? crypto.randomUUID()
        const sent: ChatAction = {
            type: 'send',
            sessionId: id,
            message,
            files: { document: proposed.document, style: sentLook?.text ?? null },
            now: Date.now(),
            review: !direct && review(),
        }
        if (!dispatch(sent)) return false
        drafting = direct
        const turn: ResumeChatTurn = {
            message,
            text: proposed.document,
            ...(style && { style: sentLook }),
            ...(shorten && { shorten }),
        }
        const reply = chatReplyOf(state.value.turn)
        if (reply?.undid != null) turn.undid = true
        if (reply?.rejected) turn.rejected = reply.rejected

        try {
            if (live) {
                await api.sendResumeChatMessage(id, turn)
            } else {
                sessionIds.value.push(id)
                startedWith = runLabel()
                unsubscribe = api.onResumeChatEvent(onEvent)
                const { liveChats } = await api.startResumeChat(id, {
                    ...turn,
                    path: doc.path,
                    trackerId: doc.trackerId,
                    history,
                })
                if (dispatch({ type: 'started', sessionId: id })) {
                    crowded.value = liveChats > RECOMMENDED_LIVE_CHATS ? liveChats : null
                }
            }
            return true
        } catch (err) {
            const type = live ? 'replyFailed' : 'startFailed'
            dispatch({ type, sessionId: id, error: ipcErrorMessage(err) })
            return false
        }
    }

    /** Ends the session, mid-reply or not. The conversation stays and the next message carries it on. */
    async function stop() {
        const id = chatSessionOf(state.value.turn)
        if (!id || !dispatch({ type: 'stop', now: Date.now() })) return
        await api.stopResumeChat(id).catch(() => {})
    }

    /** Takes back the edits `id`'s reply made. False when the buffer has moved on since. */
    function undo(id: number): boolean {
        const edit = state.value.messages.find((m) => m.id === id)?.edit
        if (!edit || !dispatch({ type: 'undo', id })) return false
        if (edit.before !== edit.after) access.write(edit.before, { undo: true })
        if (edit.style) access.style?.write(edit.style.before, { undo: true })
        bufferChanged()
        return true
    }

    /** Takes one proposed hunk into `file`'s buffer as one undo step (sc-291). False when it can't be. */
    function acceptHunk(file: ChatFile, hunk: Hunk): boolean {
        if (!dispatch({ type: 'acceptHunk', file, hunk, files: files() })) return false
        // The reducer moved the proposal's base to what the buffer is about to read, so the write isn't a user edit.
        const text = state.value.proposal?.files[file]?.base
        if (text !== undefined) writeAccepted(file, text)
        bufferChanged()
        return true
    }

    /** Drops one proposed hunk, leaving the buffer as it is. */
    function rejectHunk(file: ChatFile, hunk: Hunk): boolean {
        return dispatch({ type: 'rejectHunk', file, hunk, files: files() })
    }

    /** "Accept all": every proposed edit that still applies goes in, one undo step per file. */
    function acceptAll(): boolean {
        const { proposal } = state.value
        const now = files()
        const texts = proposal ? acceptedTexts(proposal, now) : {}
        if (!dispatch({ type: 'acceptAll', files: now })) return false
        for (const [file, text] of Object.entries(texts) as [ChatFile, string][]) {
            if (text !== now[file]) writeAccepted(file, text)
        }
        bufferChanged()
        return true
    }

    /** "Reject all": the proposal goes and the buffers stay; the next message tells the model. */
    function rejectAll(): boolean {
        return dispatch({ type: 'rejectAll', files: files() })
    }

    /** What the files would read with every proposed edit accepted; the buffers when none is pending. */
    function proposedFiles(): ChatFiles {
        return withProposal(state.value.proposal, files())
    }

    /** "New chat": back to nothing said. Clears at once; main's stop finishes after. */
    async function reset() {
        const stopping = stop()
        clearInterval(timer)
        dispatch({ type: 'reset' })
        sessionIds.value = []
        unseen.value = false
        crowded.value = null
        cleared = true
        // After the stop, so the old session's exit can't write it back.
        const text = access.read().text
        await (saved ? settle(stopping.then(() => saved.forget(text))) : stopping)
    }

    function seen() {
        unseen.value = false
    }

    /**
     * The page is going and takes the buffers with it (sc-427). A reply in progress runs on,
     * its edits held until `attach`; with none, the session stops, as nothing would show it.
     * `keepBuffer` is for a buffer that outlives the page, like a question's draft.
     */
    function detach({ keepBuffer = false } = {}) {
        if (parked) return
        const doc = access.read()
        const look = access.style?.read() ?? null
        const held: Parked = { doc, style: look, pending: {} }
        parked = held
        if (!keepBuffer) {
            access = {
                read: () => ({ ...held.doc, text: held.pending.document?.text ?? held.doc.text }),
                write: (text, how) => (held.pending.document = { text, how }),
                style: access.style && {
                    // Nothing sends while parked: no page shows a message box.
                    prepare: () => Promise.resolve(null),
                    read: () => held.pending.style?.text ?? held.style,
                    write: (text, how) => (held.pending.style = { text, how }),
                },
            }
        }
        if (!chatReplyOf(state.value.turn)) void stop()
    }

    /**
     * A page shows the chat again. Edits made while it was away go into the buffers only if
     * they still read as they did when it left (saved, not discarded or changed elsewhere),
     * since writing over anything else would lose that change. Without `next`, keeps its buffer.
     */
    async function attach(next?: ChatAccess) {
        const held = parked
        parked = null
        if (!next) return
        access = next
        if (!held) return bufferChanged()
        const { document, style: look } = held.pending
        const skipped: string[] = []
        if (document !== undefined) {
            if (next.read().text === held.doc.text) next.write(document.text, document.how)
            else skipped.push(t(editsSkipped))
        }
        if (look !== undefined) {
            const opened = await next.style?.prepare()
            if (opened && opened.text === held.style) next.style!.write(look.text, look.how)
            else skipped.push(t(STYLE_EDITS_SKIPPED))
        }
        if (skipped.length) dispatch({ type: 'notice', error: skipped.join(' ') })
        bufferChanged()
    }

    function dispose() {
        clearInterval(timer)
        void stop()
    }

    // Shown as stopped: the next message carries it on in a new session, as after Stop.
    if (saved) {
        void settle(
            saved.load(access.read().text).then(async ({ messages, review }) => {
                // Style edits need the Style tab's buffer, or the first line-up drops them.
                if (review?.files.style) await access.style?.prepare()
                if (cleared) return
                if (dispatch({ type: 'restore', messages, review }) && review) bufferChanged()
            }),
        )
    }

    const turn = computed(() => state.value.turn)
    const activity = computed(() => chatReplyOf(turn.value)?.activity ?? null)
    return {
        status: computed(() => chatStatusOf(turn.value)),
        sessionIds,
        messages: computed(() => state.value.messages),
        error: computed(() => state.value.error),
        /** The error showing is one signing in again would fix (sc-391). */
        signInNeeded: computed(
            () => state.value.error !== null && state.value.error === state.value.signInError,
        ),
        /** The model is writing a hidden edit block, so no text is arriving. */
        editing: computed(() => activity.value === 'editing'),
        /** The app is rendering the reply's edits to check them. */
        checking: computed(() => activity.value === 'checking'),
        usage: computed(() => state.value.usage),
        elapsed,
        unseen,
        crowded,
        /** The message whose edits "Undo changes" can still take back, if any. */
        undoableId: computed(() => state.value.undoableId),
        /**
         * Edits waiting for review (sc-291): each file's proposed text, against its buffer. A
         * caller checking what the chat would leave (a claim check) reads `proposedFiles()`.
         */
        proposal: computed(() => state.value.proposal),
        /** The proposal to show: while a reply runs, the one it started from, so its edits land at once when it ends. */
        shownProposal: computed(() => shownProposalOf(state.value)),
        proposedFiles,
        acceptHunk,
        rejectHunk,
        acceptAll,
        rejectAll,
        send,
        stop,
        undo,
        reset,
        seen,
        bufferChanged,
        detach,
        attach,
        dispose,
    }
}

export type ResumeChat = ReturnType<typeof createResumeChat>
