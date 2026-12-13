// The renderer's side of the dev trace (docs/ai.md, "The dev trace"): every AI
// conversation's full messages, kept by session while developer features are on, and the
// per-machine switch that shows them in place of a chat's bubbles.
import { computed, onScopeDispose, reactive, watch, type Ref } from 'vue'
import { appendSpans, type AiTraceEntry, type AiTraceEvent } from '../shared/aiTrace'
import { devFeaturesEnabled } from './devFeatures'
import { persisted } from './persisted'

export type AiTraceSession = {
    id: string
    systemPrompt: string
    model: string
    /** Each turn sent, and each reply as one entry that grows while it streams. */
    entries: AiTraceEntry[]
}

/** Oldest sessions go first, so a long run of chats can't grow without end. */
export const MAX_AI_TRACE_SESSIONS = 30

const sessions = reactive(new Map<string, AiTraceSession>())

/** The switch on the Dev page and in each chat's header. Does nothing while developer features are off. */
export const showFullAiMessages = persisted('showFullAiMessages', (stored) => stored === true)

export const fullAiMessagesShown = computed(
    () => devFeaturesEnabled.value && showFullAiMessages.value,
)

/** Exported for tests; the app's events come through `useAiTraceCollector`. */
export function recordAiTrace(event: AiTraceEvent) {
    const { sessionId, ...body } = event
    if (body.type === 'start') {
        const { type: _type, ...start } = body
        sessions.set(sessionId, { id: sessionId, ...start, entries: [] })
        while (sessions.size > MAX_AI_TRACE_SESSIONS) {
            sessions.delete(sessions.keys().next().value!)
        }
        return
    }
    // Started before the trace was on: a session is shown from its start or not at all.
    const session = sessions.get(sessionId)
    if (!session) return
    const last = session.entries.at(-1)
    if (body.type === 'output' && last?.type === 'output') appendSpans(last.spans, body.spans)
    else session.entries.push({ type: body.type, spans: appendSpans([], body.spans) })
}

/** How many characters an entry holds. */
const entryLength = (entry: AiTraceEntry) => entry.spans.reduce((n, s) => n + s.text.length, 0)

/** The sessions of one chat that were traced, in the order given. */
export function aiTraceSessions(ids: readonly string[]): AiTraceSession[] {
    return ids.flatMap((id) => sessions.get(id) ?? [])
}

/** A number that moves whenever these sessions gain an entry or a piece of a reply. */
export function aiTraceGrowth(traced: readonly AiTraceSession[]): number {
    // Every entry's length, not just the last one's: entries only grow, so the sum can't repeat.
    return traced.reduce((sum, s) => s.entries.reduce((n, e) => n + 1 + entryLength(e), sum), 0)
}

export function clearAiTrace() {
    sessions.clear()
}

/**
 * What a chat panel needs to stand the full messages in for its bubbles: the traces of
 * the sessions it ran in, the bubbles to show (none while the view is on), and a number
 * to scroll by as the trace streams.
 */
export function useChatTrace<M>(sessionIds: Ref<readonly string[]>, messages: Ref<readonly M[]>) {
    const traced = computed(() => aiTraceSessions(sessionIds.value))
    return {
        traced,
        bubbles: computed(() => (fullAiMessagesShown.value ? [] : messages.value)),
        growth: computed(() => (fullAiMessagesShown.value ? aiTraceGrowth(traced.value) : 0)),
    }
}

/**
 * Asks main for the trace while developer features are on and keeps what arrives. Called
 * once, from App.vue, so every chat is traced from its first message whether or not the
 * view is showing.
 */
export function useAiTraceCollector() {
    let unsubscribe: (() => void) | null = null

    async function setMainTracing(on: boolean) {
        try {
            await window.api.setAiTrace(on)
        } catch {
            // Main keeps its last answer; a trace that never arrives just shows nothing.
        }
    }

    watch(
        devFeaturesEnabled,
        (on) => {
            unsubscribe?.()
            unsubscribe = on ? window.api.onAiTrace(recordAiTrace) : null
            if (!on) clearAiTrace()
            void setMainTracing(on)
        },
        { immediate: true },
    )
    onScopeDispose(() => unsubscribe?.())
}
