// What every streamed conversation (the interview, the resume and question chats) shares
// below its own blocks: one reply at a time, text taken once whether streamed or whole,
// a reply's tokens, and the id each is started, found and stopped by.
import { onAiShutdown, type AiTask, type AiTaskTurnEnd } from './aiTask'
import { MAX_FIX_ATTEMPTS } from './aiTurns'
import { SpanChain, traceAi, turnSpans, type AiTurnText } from './aiTrace'
import type { TrackedAiSession } from './providers'
import type { AiUsage } from './provider'
import type { TaggedBlockFilter } from './taggedBlocks'
import { AppError } from '../handlers/shared'
import type { Message, MessageKey } from '../../i18n'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Where a conversation's turn is. `reply` is the feature's own state for the reply in
 * progress, so it only exists while there is one.
 */
export type AiConversationPhase<R> =
    | { name: 'opening' }
    | { name: 'waiting'; session: TrackedAiSession }
    | {
          name: 'replying'
          session: TrackedAiSession
          /** The session's tokens when the reply was asked for. */
          replyStart: AiUsage | null
          /** This turn's text arrived in pieces, so a whole copy of it is a repeat. */
          streamed: boolean
          reply: R
      }
    | { name: 'gone' }

export type AiConversationPhaseName = AiConversationPhase<unknown>['name']

/** Every move the phase may make; anything else is a bug. Replying to replying is a fix-up turn. */
export const AI_CONVERSATION_TRANSITIONS: Record<
    AiConversationPhaseName,
    readonly AiConversationPhaseName[]
> = {
    opening: ['waiting', 'gone'],
    waiting: ['replying', 'gone'],
    replying: ['replying', 'waiting', 'gone'],
    gone: [],
}

/**
 * One kind of hidden fix-up turn a reply may send (failed blocks, a failed check), counted
 * so a model that keeps failing can't loop. Kept in the reply, so each reply starts afresh.
 */
export class FixUps {
    private sent = 0

    constructor(private readonly max = MAX_FIX_ATTEMPTS) {}

    /** Takes an attempt; false once they are used up. */
    take(): boolean {
        if (this.sent >= this.max) return false
        this.sent++
        return true
    }

    /** The attempt just taken was the last one. */
    get last(): boolean {
        return this.sent >= this.max
    }
}

export abstract class AiConversation<R = Record<string, never>> {
    private phase: AiConversationPhase<R> = { name: 'opening' }

    /** The id the renderer picked, which its dev trace goes out under. */
    abstract readonly id: string
    /** The reply's filters in the order its text passes them, which mark what they hide for the dev trace. */
    protected abstract traceFilters(reply: R): readonly TaggedBlockFilter[]
    /** Puts the canary gate's and the filters' marks together into the trace's reply. */
    private trace = new SpanChain((spans) => traceAi(this.id, { type: 'output', spans }))

    /** A piece of the reply as it arrives, hidden blocks included. */
    protected abstract onText(text: string): void
    /** The session's token count moved. */
    protected abstract onUsage(): void
    protected abstract onTurnEnd(end: AiTaskTurnEnd): void
    /** The session is gone, though still readable here; null when the stop was asked for. */
    protected abstract onExit(error: Message | null, signIn?: true): void

    get phaseName(): AiConversationPhaseName {
        return this.phase.name
    }

    /** The one place the phase changes, so a move the table lacks fails loudly. */
    private to(next: AiConversationPhase<R>) {
        if (!AI_CONVERSATION_TRANSITIONS[this.phase.name].includes(next.name)) {
            throw new Error(`An AI conversation can't go from ${this.phase.name} to ${next.name}.`)
        }
        this.phase = next
    }

    /** `onGone` runs first once the session is gone, so its id is free by the time the feature hears. */
    async open(task: AiTask, onGone: () => void = () => {}) {
        let session: TrackedAiSession
        try {
            session = await task.start({
                onTextDelta: (text) => {
                    if (this.phase.name === 'replying') this.phase.streamed = true
                    this.onText(text)
                },
                // Only used when the provider did not stream this turn.
                onAssistantText: (text) => {
                    if (this.phase.name !== 'replying' || !this.phase.streamed) this.onText(text)
                },
                onTurnUsage: () => this.onUsage(),
                onTraceSpan: this.trace.gate,
                onTurnEnd: (end) => {
                    this.onUsage()
                    this.onTurnEnd(end)
                    this.trace.finish()
                },
                onExit: (error, signIn) => {
                    onGone()
                    this.onExit(error, signIn)
                    this.trace.finish()
                    this.to({ name: 'gone' })
                },
            })
        } catch (err) {
            // A start that never gave a session leaves nothing to open, so it is gone, not opening.
            if (this.phase.name === 'opening') this.to({ name: 'gone' })
            throw err
        }
        traceAi(this.id, {
            type: 'start',
            systemPrompt: session.systemPrompt,
            model: task.modelLabel,
        })
        // An exit before the start returned has already made it gone.
        if (this.phase.name === 'opening') this.to({ name: 'waiting', session })
    }

    /** True while the model has the turn, hidden fix-up turns included. */
    get busy() {
        return this.phase.name === 'replying'
    }

    stop() {
        this.session()?.stop()
    }

    protected get live() {
        return this.session() !== null
    }

    /** The feature's state for the reply in progress, or null between replies. */
    protected get reply(): R | null {
        return this.phase.name === 'replying' ? this.phase.reply : null
    }

    private session(): TrackedAiSession | null {
        return this.phase.name === 'waiting' || this.phase.name === 'replying'
            ? this.phase.session
            : null
    }

    /** Takes the turn for a new reply. `ended` is what to say once the session is gone. */
    protected beginReply(ended: MessageKey, reply: R) {
        if (this.phase.name === 'replying') {
            throw new AppError('errors.ai.aiConversation.busy')
        }
        if (this.phase.name !== 'waiting') throw new AppError(ended)
        const { session } = this.phase
        this.to({ name: 'replying', session, replyStart: session.usage(), streamed: false, reply })
        const filters = this.traceFilters(reply)
        const sinks = this.trace.setFilters(filters.length)
        filters.forEach((filter, i) => (filter.onSpan = sinks[i]!))
    }

    /**
     * One turn of the reply in progress: the user's message, or a hidden fix-up. A turn
     * that says where the user's words are has them marked as theirs in the dev trace.
     */
    protected sendTurn(turn: string | AiTurnText) {
        if (this.phase.name !== 'replying') return
        this.to({ ...this.phase, streamed: false })
        const sent = typeof turn === 'string' ? { text: turn } : turn
        // What is left of the last reply goes out before the turn after it.
        this.trace.finish()
        traceAi(this.id, { type: 'input', spans: turnSpans(sent) })
        this.phase.session.send(sent.text)
    }

    /**
     * Sends what went wrong back to the model as a hidden turn of the reply in progress,
     * while `fixUps` has attempts left. False once they are used up: the caller then tells
     * the user and ends the reply. `prompt` gets whether this is the last attempt, and runs
     * just before the turn goes, so it is where the reply's per-turn state is reset.
     */
    protected sendFixUp(fixUps: FixUps, prompt: (last: boolean) => string): boolean {
        if (!fixUps.take()) return false
        this.sendTurn(prompt(fixUps.last))
        return true
    }

    /** Gives the turn back, with the reply's tokens when any were reported. */
    protected endReply(): AiUsage | null {
        if (this.phase.name !== 'replying') return null
        const usage = this.replyUsage()
        this.to({ name: 'waiting', session: this.phase.session })
        this.trace.setFilters(0)
        return usage
    }

    /** The reply in progress's tokens, fix-up turns included. */
    protected replyUsage(): AiUsage | null {
        if (this.phase.name !== 'replying') return null
        const now = this.phase.session.usage()
        if (!now) return null
        const start = this.phase.replyStart
        return {
            inputTokens: now.inputTokens - (start?.inputTokens ?? 0),
            outputTokens: now.outputTokens - (start?.outputTokens ?? 0),
        }
    }

    /** This session's tokens so far. */
    protected sessionUsage(): AiUsage | null {
        return this.session()?.usage() ?? null
    }
}

/** What a start hands back once its own reads are done. */
export type AiConversationOpening<T> = {
    conversation: T
    /**
     * What it is about (a document's front matter id, a question id), by which main finds it
     * (`find`); null when there is nothing to key by. One conversation per key.
     */
    key?: string | null
    task: AiTask
    /** Sends the first message, once the session is up. */
    begin: () => void
}

// Every feature's registry, so the window going away can stop them all at once.
const registries = new Set<{ stopAll(): void }>()

// The registries whose conversations are chats the user opened, counted for the warning (sc-290).
const userChats = new Set<{ readonly size: number }>()

/** The user's chats with a session running or starting, over every chat registry. */
export function liveUserChats() {
    return [...userChats].reduce((sum, registry) => sum + registry.size, 0)
}

/** When their page is gone (closed, reloaded, crashed), since replies would go nowhere and nothing could stop them. */
export function stopAllConversations() {
    for (const registry of registries) registry.stopAll()
}

// Quit stops them too; conversations still starting are invisible to stopAllAiSessions.
onAiShutdown(stopAllConversations)

/**
 * One feature's conversations, by the id the renderer picked for each session, and by what
 * each is about (its key). The session id tells one session's late events from the next
 * one's; the key is how main finds a document's chat whichever session it is on.
 */
export class AiConversations<T extends AiConversation<unknown>> {
    private live = new Map<string, T>()
    /** Ids between the id check and `live`; a stop in that window sets `cancelled`. */
    private starting = new Map<string, { cancelled: boolean }>()
    /** Key to the session id holding it. */
    private keys = new Map<string, string>()

    /**
     * `errors` words a bad id and an ended conversation for this feature. `userChat` counts
     * these toward `liveUserChats`.
     */
    constructor(
        private errors: { invalidId: MessageKey; ended: MessageKey },
        { userChat = false } = {},
    ) {
        registries.add(this)
        if (userChat) userChats.add(this)
    }

    /** Conversations running or starting. */
    get size() {
        return this.live.size + this.starting.size
    }

    /**
     * Holds `id` while `prepare` runs, so a second start with it is refused and a stop
     * during it cancels, then opens the session and sends the first message.
     */
    async start(id: unknown, prepare: () => Promise<AiConversationOpening<T>>): Promise<void> {
        if (
            typeof id !== 'string' ||
            !UUID.test(id) ||
            this.live.has(id) ||
            this.starting.has(id)
        ) {
            throw new AppError(this.errors.invalidId)
        }
        const pending = { cancelled: false }
        this.starting.set(id, pending)
        let opened: T | null = null
        try {
            const { conversation, key, task, begin } = await prepare()
            if (pending.cancelled) return
            // A session the renderer has stopped may still be exiting; the new one replaces it.
            const held = key && this.keys.get(key)
            if (held) this.stop(held)
            this.live.set(id, conversation)
            if (key) this.keys.set(key, id)
            const forget = () => {
                this.live.delete(id)
                if (key && this.keys.get(key) === id) this.keys.delete(key)
            }
            try {
                await conversation.open(task, forget)
            } catch (err) {
                forget()
                throw err
            }
            opened = conversation
            if (pending.cancelled) return conversation.stop()
            begin()
        } catch (err) {
            opened?.stop()
            throw err
        } finally {
            this.starting.delete(id)
        }
    }

    /** Throws once the conversation has ended. */
    get(id: string): T {
        const found = this.live.get(id)
        if (!found) throw new AppError(this.errors.ended)
        return found
    }

    /** The conversation about `key`, if one is running. */
    find(key: string): T | undefined {
        const id = this.keys.get(key)
        return id === undefined ? undefined : this.live.get(id)
    }

    all(): T[] {
        return [...this.live.values()]
    }

    /** Also cancels one that is still starting. */
    stop(id: string) {
        const pending = this.starting.get(id)
        if (pending) pending.cancelled = true
        this.live.get(id)?.stop()
    }

    stopAll() {
        for (const pending of this.starting.values()) pending.cancelled = true
        for (const conversation of this.live.values()) conversation.stop()
    }
}
