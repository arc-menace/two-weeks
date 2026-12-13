// The line every reply must open with (sc-231). A model that drops it has likely
// lost track of its instructions, so the app throws that reply away.
import type { SpanSink } from './aiTrace'
import { CANARY } from '../../shared/ai'

export { CANARY }

// What the user is told is errors.ai.canary.dropped; each feature words its own copy ending with how to carry on

/** Lenient on layout (space before, text after on its line) since the point is a coherent model. */
export class CanaryGate {
    private state: 'waiting' | 'trimming' | 'passed' | 'failed' = 'waiting'
    private held = ''

    /** `onSpan` hears what it passed on and what it cut, for the dev trace. */
    constructor(private onSpan: SpanSink = () => {}) {}

    push(chunk: string): string {
        if (this.state === 'passed') return this.pass(chunk)
        if (this.state === 'failed') {
            this.mark('hidden', chunk)
            return ''
        }
        if (this.state === 'trimming') return this.trim(chunk)
        this.held += chunk
        const lead = this.held.trimStart()
        if (lead.startsWith(CANARY)) {
            // The emoji presentation selector some models add would otherwise lead the reply.
            const rest = lead.slice(CANARY.length).replace(/^️/, '')
            this.mark('hidden', this.held.slice(0, this.held.length - rest.length))
            this.held = ''
            this.state = 'trimming'
            return this.trim(rest)
        }
        // A prefix may be the canary's first half, split between two deltas.
        if (!CANARY.startsWith(lead)) {
            this.mark('hidden', this.held)
            this.held = ''
            this.state = 'failed'
        }
        return ''
    }

    /** A turn with no text has nothing to drop, so it passes; half a canary does not. */
    end(): boolean {
        const missing = this.state === 'failed' || (this.state === 'waiting' && !!this.held.trim())
        this.mark('hidden', this.held)
        this.state = 'waiting'
        this.held = ''
        return missing
    }

    private trim(text: string) {
        const rest = text.trimStart()
        this.mark('hidden', text.slice(0, text.length - rest.length))
        if (rest) this.state = 'passed'
        return this.pass(rest)
    }

    private pass(text: string) {
        this.mark('shown', text)
        return text
    }

    private mark(kind: 'shown' | 'hidden', text: string) {
        if (text) this.onSpan(kind, text)
    }
}
