// Reads the claim check's two replies (format in prompts/claim-check/result-format.md):
// the claims it flags in a document, and the journal changes it proposes from the
// user's answers. Both blocks are small, so anything wrong sends the whole block
// back for a fix rather than being dropped. Entries go by the journal's refs
// (resumeImportJournal.ts), so the model never sees an id and can only change
// entries it was shown.
import type { BlockRead } from './aiTurns'
import { readTaggedJson } from './aiTurns'
import type { ResumeJournal, Saved } from './resumeImportJournal'
import { entryFieldsOver } from './interviewUpdate'
import { isObj } from '../listing/normalize'
import type { JournalEntry } from '../../models'
import type { InterviewEntryFields } from '../../shared/ai'
import {
    CLAIM_VERDICTS,
    type ClaimJournalChange,
    type ClaimVerdict,
    type FlaggedClaim,
} from '../../shared/claimCheck'

export const CLAIMS_TAG = 'claims'
export const CHANGES_TAG = 'journal-changes'

const MAX_CLAIMS = 60
const MAX_CHANGES = 30
const MAX_QUOTE = 1_000
const MAX_REASON = 2_000

const text = (value: unknown, max: number) =>
    typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null

/** Quotes, dashes and spacing as models tend to retype them, so a near-copy still finds its line. */
const loose = (value: string) =>
    value
        .replace(/[‘’‛′]/g, "'")
        .replace(/[“”‟″]/g, '"')
        .replace(/[–—−]/g, '-')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase()

/** The 1-based line a quote starts on, exactly or loosely; null when the document doesn't hold it. */
export function lineOfQuote(document: string, quote: string): number | null {
    const at = document.indexOf(quote)
    if (at !== -1) return document.slice(0, at).split('\n').length
    const wanted = loose(quote)
    if (!wanted) return null
    const lines = document.split('\n')
    const found = lines.findIndex((line) => loose(line).includes(wanted))
    return found === -1 ? null : found + 1
}

const isVerdict = (value: unknown): value is ClaimVerdict =>
    CLAIM_VERDICTS.includes(value as ClaimVerdict)

function claimOf(raw: unknown, document: string): FlaggedClaim | string {
    if (!isObj(raw)) return 'must be a JSON object.'
    const quote = text(raw.quote, MAX_QUOTE)
    if (!quote) return '"quote" must be the claim\'s text.'
    if (!isVerdict(raw.verdict)) {
        return `"verdict" must be ${CLAIM_VERDICTS.map((v) => `"${v}"`).join(' or ')}.`
    }
    const reason = text(raw.reason, MAX_REASON)
    if (!reason) return '"reason" must say why the claim is flagged.'
    const question = raw.question ?? null
    if (question !== null && typeof question !== 'string') {
        return '"question" must be text or null.'
    }
    return {
        quote,
        line: lineOfQuote(document, quote),
        verdict: raw.verdict,
        reason,
        question: text(question, MAX_REASON),
    }
}

/** The `<claims>` block: every flagged claim checked, against the document it quotes. */
export function parseClaimsReply(
    reply: string,
    document: string,
): BlockRead<{ claims: FlaggedClaim[]; checked: number }> {
    const read = readTaggedJson(reply, CLAIMS_TAG)
    if ('error' in read) return read
    const raw = read.value
    if (!isObj(raw)) return { error: 'The block must be a JSON object.' }
    const { checked } = raw
    if (typeof checked !== 'number' || !Number.isInteger(checked) || checked < 0) {
        return { error: '"checked" must be the number of claims you checked.' }
    }
    if (!Array.isArray(raw.flagged)) return { error: '"flagged" must be a list.' }
    const claims: FlaggedClaim[] = []
    const seen = new Set<string>()
    for (const [i, item] of raw.flagged.slice(0, MAX_CLAIMS).entries()) {
        const claim = claimOf(item, document)
        if (typeof claim === 'string') return { error: `Flagged claim ${i + 1}: ${claim}` }
        // The same claim twice would ask the user the same thing twice.
        if (seen.has(loose(claim.quote))) continue
        seen.add(loose(claim.quote))
        claims.push(claim)
    }
    return { value: { claims, checked: Math.max(checked, claims.length) } }
}

/** Where a saved entry lives, by its ref. */
type EntrySlot = {
    saved: Saved<InterviewEntryFields>
    workExperienceId: string | null
    owner: string | null
}

function entrySlots(journal: ResumeJournal) {
    const slots = new Map<string, EntrySlot>()
    for (const job of journal.jobs.values()) {
        for (const [ref, saved] of job.entries) {
            slots.set(ref, { saved, workExperienceId: job.id, owner: job.label })
        }
    }
    for (const [ref, saved] of journal.highlights) {
        slots.set(ref, { saved, workExperienceId: null, owner: null })
    }
    return slots
}

const refOf = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

function changeOf(
    raw: unknown,
    journal: ResumeJournal,
    slots: Map<string, EntrySlot>,
    originals: Map<string, JournalEntry>,
    used: Set<string>,
): ClaimJournalChange | string {
    if (!isObj(raw)) return 'must be a JSON object.'
    const change = raw
    if (change.op === 'add') {
        const job = change.job ?? null
        const saved = job === null ? null : journal.jobs.get(refOf(job))
        if (saved === undefined) return `There is no job ${JSON.stringify(job)}.`
        const read = entryFieldsOver(null, change.fields)
        if ('error' in read) return read.error
        return {
            kind: 'new',
            workExperienceId: saved?.id ?? null,
            owner: saved?.label ?? null,
            entry: read.fields,
        }
    }
    if (change.op === 'update') {
        const ref = refOf(change.ref)
        const slot = slots.get(ref)
        const original = slot && originals.get(slot.saved.id)
        if (!slot || !original) return `There is no entry "${ref}".`
        if (used.has(ref)) return `"${ref}" is changed twice; put both in one change.`
        used.add(ref)
        const read = entryFieldsOver(slot.saved.fields, change.fields)
        if ('error' in read) return read.error
        return {
            kind: 'updated',
            workExperienceId: slot.workExperienceId,
            owner: slot.owner,
            original,
            entry: read.fields,
        }
    }
    return `Unknown op ${JSON.stringify(change.op)}; use "add" or "update".`
}

/**
 * The `<journal-changes>` block, refs resolved against `journal`. `originals` are the
 * saved entries by id, which an update carries so review can show what it changes.
 */
export function parseChangesReply(
    reply: string,
    journal: ResumeJournal,
    originals: Map<string, JournalEntry>,
): BlockRead<ClaimJournalChange[]> {
    const read = readTaggedJson(reply, CHANGES_TAG)
    if ('error' in read) return read
    const raw = read.value
    if (!isObj(raw)) return { error: 'The block must be a JSON object.' }
    if (!Array.isArray(raw.changes)) return { error: '"changes" must be a list.' }
    if (raw.changes.length > MAX_CHANGES) {
        return { error: `Send at most ${MAX_CHANGES} changes.` }
    }
    const slots = entrySlots(journal)
    const used = new Set<string>()
    const changes: ClaimJournalChange[] = []
    for (const [i, item] of raw.changes.entries()) {
        const change = changeOf(item, journal, slots, originals, used)
        if (typeof change === 'string') return { error: `Change ${i + 1}: ${change}` }
        changes.push(change)
    }
    return { value: changes }
}
