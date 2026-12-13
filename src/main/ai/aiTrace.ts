// Where a conversation's dev trace goes (docs/ai.md, "The dev trace"). Nothing is sent
// until the renderer asks, so the raw stream only crosses while developer features are on.
import {
    appendSpans,
    type AiTraceEvent,
    type AiTraceEventBody,
    type AiTraceSpan,
} from '../../shared/aiTrace'

type AiTraceSink = (event: AiTraceEvent) => void

let sink: AiTraceSink | null = null

/** Null turns the trace off. */
export function setAiTraceSink(next: AiTraceSink | null) {
    sink = next
}

export function traceAi(sessionId: string, body: AiTraceEventBody) {
    sink?.({ ...body, sessionId })
}

/**
 * Hears what a filter took in, piece by piece as it settles: shown is what it passed on,
 * hidden what it kept back. The pieces join up to exactly its input, in order.
 */
export type SpanSink = (kind: 'shown' | 'hidden', text: string) => void

/** A turn about to go to the model, and where in it the user's own words sit. */
export type AiTurnText = { text: string; user?: { start: number; end: number } }

/** Words the user typed, as a whole turn or a part of one. */
export function userTurn(text: string): AiTurnText {
    return { text, user: { start: 0, end: text.length } }
}

/** Joins a turn's parts with blank lines, skipping empty ones, and keeps where the user's words land. */
export function joinTurn(parts: readonly (string | AiTurnText | false | null | undefined)[]) {
    const turn: AiTurnText = { text: '' }
    for (const part of parts) {
        if (!part || !(typeof part === 'string' ? part : part.text)) continue
        if (turn.text) appendTurn(turn, '\n\n')
        appendTurn(turn, part)
    }
    return turn
}

/** Adds `part` to the end of `turn`, keeping where the user's words land. */
export function appendTurn(turn: AiTurnText, part: string | AiTurnText) {
    const { text, user } = typeof part === 'string' ? { text: part } : part
    if (user) turn.user = { start: turn.text.length + user.start, end: turn.text.length + user.end }
    turn.text += text
}

/** A turn as the trace marks it: the user's words shown, the app's text around them system. */
export function turnSpans({ text, user }: AiTurnText): AiTraceSpan[] {
    if (!user) return appendSpans([], [{ kind: 'system', text }])
    return appendSpans(
        [],
        [
            { kind: 'system', text: text.slice(0, user.start) },
            { kind: 'shown', text: text.slice(user.start, user.end) },
            { kind: 'system', text: text.slice(user.end) },
        ],
    )
}

/**
 * Puts together what a chain of filters each said of their own input into one marking of
 * the raw reply. Stage 0 is the canary gate; each later stage takes exactly the text the one
 * before it showed. A stage's shown text is final only once the stage after it has marked
 * it, so a piece goes out as soon as every stage below has settled it.
 */
export class SpanChain {
    /** Per stage, what it said that the stages after it haven't finished marking. */
    private said: AiTraceSpan[][] = [[]]
    /** Moves with each new set of filters, so the old ones' sinks go quiet. */
    private generation = 0

    constructor(private emit: (spans: AiTraceSpan[]) => void) {}

    /** The canary gate's sink, which lasts the session. */
    readonly gate: SpanSink = (kind, text) => this.hear(0, kind, text)

    /**
     * The sinks for the filters after the gate, in the order text passes them. Settles what
     * the previous filters left first, since their text no longer goes anywhere.
     */
    setFilters(filters: number): SpanSink[] {
        this.finish()
        const set = ++this.generation
        this.said = Array.from({ length: filters + 1 }, () => [])
        return Array.from({ length: filters }, (_, i): SpanSink => {
            return (kind, text) => {
                if (set === this.generation) this.hear(i + 1, kind, text)
            }
        })
    }

    /**
     * Sends what is left as the deepest stage that saw it said, for the end of a turn: text a
     * stage showed that never reached the next one (no reply took it) stays shown.
     */
    finish() {
        this.drain(true)
        for (const said of this.said) said.length = 0
    }

    private hear(stage: number, kind: 'shown' | 'hidden', text: string) {
        if (!text) return
        appendSpans(this.said[stage]!, [{ kind, text }])
        this.drain(false)
    }

    private drain(final: boolean) {
        const last = this.said.length - 1
        let below: AiTraceSpan[] = []
        // Nothing comes after the last stage, so what it shows is settled.
        for (let stage = last; stage >= 0; stage--) {
            below = refine(this.said[stage]!, below, final || stage === last)
        }
        if (below.length) this.emit(below)
    }
}

/**
 * Takes from `upper` what `lower` (the next stage's marking of upper's shown text) has
 * settled, and returns it with upper's shown text swapped for lower's marks. With `final`,
 * shown text lower never got stays shown. Both lists are consumed in place.
 */
function refine(upper: AiTraceSpan[], lower: AiTraceSpan[], final: boolean): AiTraceSpan[] {
    const out: AiTraceSpan[] = []
    while (upper.length) {
        const head = upper[0]!
        if (head.kind !== 'shown') {
            appendSpans(out, [upper.shift()!])
            continue
        }
        while (head.text && lower.length) {
            const next = lower[0]!
            const take = Math.min(head.text.length, next.text.length)
            appendSpans(out, [{ kind: next.kind, text: next.text.slice(0, take) }])
            head.text = head.text.slice(take)
            next.text = next.text.slice(take)
            if (!next.text) lower.shift()
        }
        if (head.text && !final) break
        appendSpans(out, [upper.shift()!])
    }
    return out
}
