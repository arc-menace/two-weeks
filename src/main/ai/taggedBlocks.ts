// Hides a model's tagged blocks from streamed chat text and collects their bodies.
// The interview's update blocks and the resume chat's edits both run through it.
import type { SpanSink } from './aiTrace'

/** Length of the longest tail of `text` that is a proper prefix of `tag`. */
function partialTagLength(text: string, tag: string) {
    for (let k = Math.min(tag.length - 1, text.length); k > 0; k--) {
        if (text.endsWith(tag.slice(0, k))) return k
    }
    return 0
}

/**
 * Strips blocks between `open` and `close` out of streamed text. Holds back a
 * tail that might be the start of a tag, so one split across two deltas never leaks.
 */
export class TaggedBlockFilter {
    private pending = ''
    private hidden = false
    private body = ''
    private done: string[] = []

    /** Hears what it let through and what it kept back, once settled; set by the conversation for its dev trace. */
    onSpan: SpanSink = () => {}

    constructor(
        private open: string,
        private close: string,
    ) {}

    /** True while inside a block that has not closed. */
    get inBlock() {
        return this.hidden
    }

    push(chunk: string): string {
        this.pending += chunk
        let visible = ''
        for (;;) {
            const tag = this.hidden ? this.close : this.open
            const at = this.pending.indexOf(tag)
            if (at !== -1) {
                const before = this.pending.slice(0, at)
                if (this.hidden) {
                    this.done.push(this.body + before)
                    this.body = ''
                    this.mark('hidden', before + tag)
                } else {
                    visible += before
                    this.mark('shown', before)
                    this.mark('hidden', tag)
                }
                this.pending = this.pending.slice(at + tag.length)
                this.hidden = !this.hidden
                continue
            }
            const keep = partialTagLength(this.pending, tag)
            const settled = this.pending.slice(0, this.pending.length - keep)
            if (this.hidden) this.body += settled
            else visible += settled
            this.mark(this.hidden ? 'hidden' : 'shown', settled)
            this.pending = this.pending.slice(this.pending.length - keep)
            return visible
        }
    }

    /** Bodies of the blocks closed since the last call. */
    takeBlocks(): string[] {
        const blocks = this.done
        this.done = []
        return blocks
    }

    flush(): string {
        const visible = this.hidden ? '' : this.pending
        this.mark(this.hidden ? 'hidden' : 'shown', this.pending)
        this.pending = ''
        this.body = ''
        this.hidden = false
        return visible
    }

    private mark(kind: 'shown' | 'hidden', text: string) {
        if (text) this.onSpan(kind, text)
    }
}
