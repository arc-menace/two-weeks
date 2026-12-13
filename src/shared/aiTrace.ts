// The dev trace of an AI conversation (docs/ai.md, "The dev trace"): what main really
// sent the model and got back, for the "Full AI messages" view. Same import rules as
// ipcContract.ts: no electron, no node, no drizzle.

/**
 * system: written by the app for the model. hidden: written by the model, kept from the
 * user. shown: what the chat shows, the user's own words included.
 */
export type AiTraceKind = 'system' | 'hidden' | 'shown'

export type AiTraceSpan = { kind: AiTraceKind; text: string }

export type AiTraceEventBody =
    /** Once per session, before anything is sent. */
    | {
          type: 'start'
          systemPrompt: string
          /** The model as the pickers name it. */
          model: string
      }
    /** A turn as the model got it, the user's own words marked shown. */
    | { type: 'input'; spans: readonly AiTraceSpan[] }
    /** The next settled piece of the reply, as main's filters marked it. */
    | { type: 'output'; spans: readonly AiTraceSpan[] }

export type AiTraceEvent = AiTraceEventBody & { sessionId: string }

/** What a session's trace keeps after its start: each turn, and each reply as one entry. */
export type AiTraceEntry = { type: 'input' | 'output'; spans: AiTraceSpan[] }

/** Adds `more` to `spans`, joining a neighbour of the same kind and dropping empty ones. */
export function appendSpans(spans: AiTraceSpan[], more: readonly AiTraceSpan[]) {
    for (const { kind, text } of more) {
        if (!text) continue
        const last = spans.at(-1)
        if (last?.kind === kind) last.text += text
        else spans.push({ kind, text })
    }
    return spans
}
