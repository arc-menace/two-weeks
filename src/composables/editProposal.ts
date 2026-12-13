// The hunk rules behind reviewing the AI chat's edits (sc-291), as text in and text out so they
// run without Monaco: a hunk taken into the buffer or dropped from the proposal, and a proposal
// lined up again with a buffer the user changed under it. Lines are split on `\n` alone, which
// numbers them as Monaco does, so a hunk read off the diff editor lands on the same lines here.
import { diffArrays } from 'diff'

/** Lines `start` up to but not including `end`, from 0; an empty span is the point before `start`. */
export type LineSpan = { start: number; end: number }

/** One changed region: `from`'s lines read as `to`'s. */
export type Hunk = { from: LineSpan; to: LineSpan }

const linesOf = (text: string) => text.split('\n')

/** The changed regions from `from` to `to`, in order. */
export function lineHunks(from: string, to: string): Hunk[] {
    const hunks: Hunk[] = []
    let [a, b] = [0, 0]
    let open: Hunk | null = null
    for (const change of diffArrays(linesOf(from), linesOf(to))) {
        if (!change.added && !change.removed) {
            open = null
            a += change.count
            b += change.count
            continue
        }
        if (!open) {
            open = { from: { start: a, end: a }, to: { start: b, end: b } }
            hunks.push(open)
        }
        if (change.removed) open.from.end = a += change.count
        else open.to.end = b += change.count
    }
    return hunks
}

/** Whether two spans share a line or, when either is empty, touch: an insertion beside a change is that change's business. */
export function overlaps(a: LineSpan, b: LineSpan) {
    if (a.start === a.end || b.start === b.end) return a.start <= b.end && b.start <= a.end
    return a.start < b.end && b.start < a.end
}

/** Whether `hunk`'s proposed lines are one of the stale spans, so it can only be rejected. */
export const isStale = (hunk: Hunk, stale: readonly LineSpan[]) =>
    stale.some((span) => overlaps(hunk.to, span))

const fits = (span: LineSpan, text: string) =>
    span.start >= 0 && span.start <= span.end && span.end <= linesOf(text).length

/** Whether `hunk` is a region of these two texts, so it can be accepted or rejected. */
export const hunkFits = (buffer: string, proposal: string, hunk: Hunk) =>
    fits(hunk.from, buffer) && fits(hunk.to, proposal)

function splice(text: string, span: LineSpan, lines: string[]) {
    const all = linesOf(text)
    return [...all.slice(0, span.start), ...lines, ...all.slice(span.end)].join('\n')
}

/** The buffer with one hunk of the proposal taken into it. */
export const acceptHunk = (buffer: string, proposal: string, hunk: Hunk) =>
    splice(buffer, hunk.from, linesOf(proposal).slice(hunk.to.start, hunk.to.end))

/** The proposal with one hunk put back as the buffer reads. */
export const rejectHunk = (buffer: string, proposal: string, hunk: Hunk) =>
    splice(proposal, hunk.to, linesOf(buffer).slice(hunk.from.start, hunk.from.end))

/** The stale spans once `hunk` is rejected: its own go, and those after it move with its lines. */
export function staleAfterReject(stale: readonly LineSpan[], hunk: Hunk): LineSpan[] {
    const moved = hunk.from.end - hunk.from.start - (hunk.to.end - hunk.to.start)
    return stale
        .filter((span) => !overlaps(span, hunk.to))
        .map((span) =>
            span.start >= hunk.to.end ? { start: span.start + moved, end: span.end + moved } : span,
        )
}

/** The proposal with its stale hunks rejected: what accepting everything that still can would leave. */
export function withoutStale(buffer: string, proposal: string, stale: readonly LineSpan[]) {
    if (!stale.length) return proposal
    let text = proposal
    // Last first, so the earlier hunks' lines stay where they were.
    for (const hunk of lineHunks(buffer, proposal).reverse()) {
        if (isStale(hunk, stale)) text = rejectHunk(buffer, text, hunk)
    }
    return text
}

type Side = Hunk & { lines: string[] }

/**
 * The proposal moved onto a buffer that changed from `base` under it, like a three-way merge.
 * A proposed hunk clear of the user's changes moves with them; one that meets a change and
 * doesn't make the same one is stale: it keeps the proposal's lines there, so the user sees
 * what the AI wanted, but accepting it would undo their change. Hunks stale before stay so.
 */
export function rebase(
    base: string,
    proposal: string,
    stale: readonly LineSpan[],
    buffer: string,
): { text: string; stale: LineSpan[] } {
    const baseLines = linesOf(base)
    const sides = (to: string): Side[] =>
        lineHunks(base, to).map((h) => ({
            ...h,
            lines: linesOf(to).slice(h.to.start, h.to.end),
        }))
    const ours = sides(proposal)
    const theirs = new Set(sides(buffer))
    const wasStale = new Set(ours.filter((h) => isStale(h, stale)))

    type Cluster = { from: LineSpan; ours: Side[]; theirs: Side[] }
    const clusters: Cluster[] = []
    const ordered = [...ours, ...theirs].sort(
        (x, y) => x.from.start - y.from.start || x.from.end - y.from.end,
    )
    for (const hunk of ordered) {
        let cluster = clusters.at(-1)
        if (!cluster || !overlaps(cluster.from, hunk.from)) {
            cluster = { from: { ...hunk.from }, ours: [], theirs: [] }
            clusters.push(cluster)
        }
        cluster.from.end = Math.max(cluster.from.end, hunk.from.end)
        cluster[theirs.has(hunk) ? 'theirs' : 'ours'].push(hunk)
    }

    /** The base's lines in `span`, with `hunks` made. */
    const region = (span: LineSpan, hunks: Side[]) => {
        const lines: string[] = []
        let at = span.start
        for (const h of hunks) {
            lines.push(...baseLines.slice(at, h.from.start), ...h.lines)
            at = h.from.end
        }
        return [...lines, ...baseLines.slice(at, span.end)]
    }

    const out: string[] = []
    const next: LineSpan[] = []
    let at = 0
    for (const cluster of clusters) {
        out.push(...baseLines.slice(at, cluster.from.start))
        at = cluster.from.end
        const start = out.length
        const mine = region(cluster.from, cluster.ours)
        const yours = region(cluster.from, cluster.theirs)
        if (
            !cluster.ours.length ||
            (cluster.theirs.length && mine.join('\n') === yours.join('\n'))
        ) {
            out.push(...yours)
            continue
        }
        out.push(...mine)
        if (cluster.theirs.length || cluster.ours.some((h) => wasStale.has(h))) {
            next.push({ start, end: out.length })
        }
    }
    out.push(...baseLines.slice(at))
    return { text: out.join('\n'), stale: next }
}

/** A Monaco diff's line change (1-based, an end of 0 for an empty side) as a hunk. */
export function hunkOfLineChange(change: {
    originalStartLineNumber: number
    originalEndLineNumber: number
    modifiedStartLineNumber: number
    modifiedEndLineNumber: number
}): Hunk {
    const span = (start: number, end: number): LineSpan =>
        end === 0 ? { start, end: start } : { start: start - 1, end }
    return {
        from: span(change.originalStartLineNumber, change.originalEndLineNumber),
        to: span(change.modifiedStartLineNumber, change.modifiedEndLineNumber),
    }
}
