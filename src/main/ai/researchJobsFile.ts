// Company research's job list as one JSON file in userData, so queued jobs and unsaved proposals
// come back after a restart or crash (sc-528). A file, not the database: the list is this device's
// work in progress, not data to sync or back up, and it is only ever read or written whole.
import { readFile } from 'node:fs/promises'
import { isAiEffort } from '../../shared/ai'
import { writeAtomic } from '../atomicWrite'
import { hasMessage, type Message, type MessageParams } from '../../i18n'
import {
    RESEARCH_JOB_STATES,
    type CompanyResearchProposal,
    type ResearchJob,
    type ResearchJobOutcome,
    type ResearchJobState,
} from '../../shared/companyResearch'

const VERSION = 1

let file: string | null = null

/** Called once by createServices with userData/research-jobs.json. */
export function initResearchJobsFile(target: string) {
    file = target
}

function target() {
    if (!file) throw new Error('initResearchJobsFile() has not been called')
    return file
}

// One write at a time, and only the newest list: usage ticks would otherwise queue a write each.
let next: string | null = null
let writing: Promise<void> | null = null

/** Saves `jobs` as the list to restore; resolves once it (or a newer list) is on disk. */
export function writeResearchJobs(jobs: ResearchJob[]) {
    next = JSON.stringify({ version: VERSION, jobs })
    writing ??= flush().finally(() => (writing = null))
    return writing
}

/** Resolves once every write asked for so far has finished. */
export async function researchJobsSettled() {
    await writing
}

async function flush() {
    const dest = target()
    while (next !== null) {
        const snapshot = next
        next = null
        try {
            await writeAtomic(dest, snapshot, { makeFolder: true })
        } catch (err) {
            console.warn('[research] job list not saved:', err)
        }
    }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

const isState = (value: unknown): value is ResearchJobState =>
    RESEARCH_JOB_STATES.includes(value as ResearchJobState)

// Our own normalized output, so the shape is checked only enough that the review modal can't throw.
function proposalOf(value: unknown): CompanyResearchProposal | null {
    if (!isObject(value)) return null
    const { fields, facts, notes, sources } = value
    if (![fields, facts, sources].every(Array.isArray)) return null
    if (notes !== null && typeof notes !== 'string') return null
    return value as unknown as CompanyResearchProposal
}

function usageOf(value: unknown): ResearchJob['usage'] {
    if (!isObject(value)) return null
    const { inputTokens, outputTokens } = value
    if (typeof inputTokens !== 'number' || typeof outputTokens !== 'number') return null
    return { inputTokens, outputTokens }
}

// A key a later build dropped reads as none rather than showing its path
function errorOf(value: unknown): Message | null {
    if (!isObject(value) || typeof value.key !== 'string' || !hasMessage(value.key)) return null
    const params = isObject(value.params) ? (value.params as MessageParams) : undefined
    return { key: value.key, ...(params && { params }) }
}

function jobOf(raw: unknown): ResearchJob | null {
    if (!isObject(raw)) return null
    const { id, companyId, companyName, state } = raw
    if (typeof id !== 'string' || typeof companyId !== 'string' || !isState(state)) return null
    const outcome = outcomeOf(state, raw)
    if (!outcome) return null
    return {
        id,
        companyId,
        companyName: typeof companyName === 'string' ? companyName : '',
        model: typeof raw.model === 'string' ? raw.model : null,
        effort: isAiEffort(raw.effort) ? raw.effort : null,
        usage: usageOf(raw.usage),
        ...outcome,
    }
}

function outcomeOf(
    state: ResearchJobState,
    raw: Record<string, unknown>,
): ResearchJobOutcome | null {
    if (state === 'ready') {
        const proposal = proposalOf(raw.proposal)
        // A ready job is only its proposal; without one there is nothing to review.
        return proposal && { state, proposal }
    }
    if (state === 'failed') {
        return { state, error: errorOf(raw.error) ?? { key: 'errors.ai.companyResearch.failed' } }
    }
    return { state }
}

/** The saved list; a missing or unreadable file reads as empty, and a bad entry is skipped. */
export async function readResearchJobs(): Promise<ResearchJob[]> {
    await researchJobsSettled()
    let text: string
    try {
        text = await readFile(target(), 'utf8')
    } catch {
        return []
    }
    try {
        const saved: unknown = JSON.parse(text)
        if (!isObject(saved) || saved.version !== VERSION || !Array.isArray(saved.jobs)) {
            throw new Error('not a research job list')
        }
        return saved.jobs.map(jobOf).filter((job) => job !== null)
    } catch (err) {
        console.warn('[research] saved job list unreadable, starting empty:', err)
        return []
    }
}
