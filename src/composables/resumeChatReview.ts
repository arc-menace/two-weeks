// A reply's edits held for review (sc-291), as a value and pure steps over it, for the chat's
// reducer (resumeChatState.ts). The proposal is what each file would read with every edit still
// proposed; the buffer stays the original, so the diff is buffer against proposal.
import {
    acceptHunk,
    hunkFits,
    isStale,
    rebase,
    rejectHunk,
    staleAfterReject,
    withoutStale,
    type Hunk,
    type LineSpan,
} from './editProposal'
import type { ChatFile, ChatFiles } from './resumeChatState'

/** One file's edits waiting for review. */
export type ProposedFile = {
    /** The buffer the proposal was last lined up with; one that moves off it is rebased onto it. */
    base: string
    /** The file with every edit still proposed: the AI's result, less the hunks the user rejected. */
    text: string
    /** Spans of `text` whose edits no longer line up with the buffer, so they can only be rejected. */
    stale: LineSpan[]
}

export type ChatProposal = {
    files: Partial<Record<ChatFile, ProposedFile>>
    /** The replies whose edits it holds; the last one's bubble has Accept all and Reject all. */
    messageIds: number[]
    /** Some edit was taken into a buffer. */
    accepted: boolean
    /** Some edit was rejected, or went with a file that closed. */
    rejected: boolean
    /** Edits were rejected since the model last saw the proposal, which a message refining it says. */
    untold: boolean
    /** The PDF's page count when the app checked the proposal, until either changes. */
    pages: number | null
}

/** How a review ended, as a reply's edit line reads after it. */
export type ReviewOutcome = 'accepted' | 'rejected' | 'partly'

export const CHAT_FILES: readonly ChatFile[] = ['document', 'style']

/** The proposal with `file` reading `text` after an edit; `base` is the buffer the model was sent, for a file not yet proposed. */
export function proposeEdit(
    proposal: ChatProposal | null,
    file: ChatFile,
    base: string,
    text: string,
): ChatProposal {
    const held = proposal ?? {
        files: {},
        messageIds: [],
        accepted: false,
        rejected: false,
        untold: false,
        pages: null,
    }
    const was = held.files[file]
    return {
        ...held,
        files: {
            ...held.files,
            [file]: { base: was?.base ?? base, text, stale: was?.stale ?? [] },
        },
        pages: null,
    }
}

/**
 * The proposal once the buffers read `files`: rebased where a buffer moved off its base, and
 * without the files whose every hunk is settled; the same object when nothing changed.
 */
export function settleProposal(proposal: ChatProposal, files: ChatFiles): ChatProposal {
    let next = proposal
    for (const file of CHAT_FILES) {
        const held = next.files[file]
        if (!held) continue
        const buffer = files[file]
        if (buffer === null) {
            // The Style tab closed: its buffer, and the edits proposed for it, are gone.
            next = { ...next, files: without(next.files, file), rejected: true, untold: true }
        } else if (held.text === buffer) {
            next = { ...next, files: without(next.files, file) }
        } else if (buffer !== held.base) {
            const moved = { base: buffer, ...rebase(held.base, held.text, held.stale, buffer) }
            const settled = moved.text === buffer
            next = {
                ...next,
                pages: null,
                files: settled ? without(next.files, file) : { ...next.files, [file]: moved },
            }
        }
    }
    return next
}

/** Whether the review has anything left in it; one without is over. */
export const hasEdits = (proposal: ChatProposal) => CHAT_FILES.some((f) => proposal.files[f])

function without(files: ChatProposal['files'], file: ChatFile): ChatProposal['files'] {
    const { [file]: _gone, ...rest } = files
    return rest
}

/** The proposal with `hunk` taken into `file`'s buffer, its base the buffer that makes; unchanged when it can't be. */
export function acceptHunkIn(
    proposal: ChatProposal,
    file: ChatFile,
    hunk: Hunk,
    buffer: string | null,
): ChatProposal {
    const held = proposal.files[file]
    if (!held || buffer === null || !hunkFits(buffer, held.text, hunk)) return proposal
    if (isStale(hunk, held.stale)) return proposal
    const base = acceptHunk(buffer, held.text, hunk)
    if (base === buffer) return proposal
    return { ...proposal, accepted: true, files: { ...proposal.files, [file]: { ...held, base } } }
}

/** The proposal with `hunk` put back as `file`'s buffer reads; unchanged when it can't be. */
export function rejectHunkIn(
    proposal: ChatProposal,
    file: ChatFile,
    hunk: Hunk,
    buffer: string | null,
): ChatProposal {
    const held = proposal.files[file]
    if (!held || buffer === null || !hunkFits(buffer, held.text, hunk)) return proposal
    const text = rejectHunk(buffer, held.text, hunk)
    if (text === held.text) return proposal
    const stale = staleAfterReject(held.stale, hunk)
    return {
        ...proposal,
        rejected: true,
        untold: true,
        pages: null,
        files: { ...proposal.files, [file]: { ...held, text, stale } },
    }
}

/** The proposal with its stale hunks rejected, as a message refining it sends. */
export function withoutStaleIn(proposal: ChatProposal, files: ChatFiles): ChatProposal {
    let next = proposal
    for (const file of CHAT_FILES) {
        const held = next.files[file]
        const buffer = files[file]
        if (!held?.stale.length || buffer === null) continue
        const text = withoutStale(buffer, held.text, held.stale)
        next = {
            ...next,
            rejected: true,
            untold: true,
            pages: null,
            files: { ...next.files, [file]: { ...held, text, stale: [] } },
        }
    }
    return next
}

/** What "Accept all" writes to each buffer: every hunk that still can be. */
export function acceptedTexts(proposal: ChatProposal, files: ChatFiles) {
    const texts: Partial<Record<ChatFile, string>> = {}
    for (const file of CHAT_FILES) {
        const held = proposal.files[file]
        const buffer = files[file]
        if (held && buffer !== null) texts[file] = withoutStale(buffer, held.text, held.stale)
    }
    return texts
}

/** Whether "Accept all" leaves some edit out, as it does a stale one. */
export const leavesStale = (proposal: ChatProposal) =>
    CHAT_FILES.some((f) => !!proposal.files[f]?.stale.length)

export function outcomeOf({
    accepted,
    rejected,
}: Pick<ChatProposal, 'accepted' | 'rejected'>): ReviewOutcome {
    if (!rejected) return 'accepted'
    return accepted ? 'partly' : 'rejected'
}

/** The proposal's files laid over the buffers: what they would read if all were accepted. */
export function withProposal(proposal: ChatProposal | null, files: ChatFiles): ChatFiles {
    return {
        document: proposal?.files.document?.text ?? files.document,
        style: proposal?.files.style?.text ?? files.style,
    }
}
