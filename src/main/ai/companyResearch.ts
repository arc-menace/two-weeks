// AI research on companies (sc-82): a queue in main, one run at a time, so it keeps going when
// the user leaves the page. Each run is a web-tools-only session that answers with a tagged block;
// the parsed proposal waits on its job until the user saves or dismisses it. Every change goes to
// the renderer as the whole job list and to researchJobsFile.ts, so the list outlives a restart.
import { randomUUID } from 'node:crypto'
import { onAiShutdown, prepareAiTask } from './aiTask'
import { askParsed, AiTurns, TurnsClosedError } from './aiTurns'
import { parseResearchBlock, RESULT_TAG } from './companyResearchResult'
import { readResearchJobs, writeResearchJobs } from './researchJobsFile'
import { fillPrompt, readPrompt } from './prompts'
import { AppError } from '../handlers/shared'
import { appErrorMessage } from './provider'
import { GetCompany, SaveCompanyResearch } from '../handlers/companyHandler'
import { companyProfileForPrompt } from '../../shared/companyProfile'
import {
    companyFacts,
    RESEARCH_FACT_LABELS,
    type CompanyResearchProposal,
    type CompanyResearchSave,
    type ResearchJob,
    type ResearchJobOutcome,
} from '../../shared/companyResearch'
import { formatRating } from '../../shared/companyRating'
import { nowIso } from '../../db/clock'
import { track } from '../telemetry/telemetry'
import { bucket } from '../telemetry/events'

const PROMPT_DIR = 'company-research'
/** Searching and reading pages takes a while; past this the run is a failure. */
export const RESEARCH_TIMEOUT_MS = 10 * 60_000
const MAX_BATCH = 200

export type ResearchEmitter = (jobs: ResearchJob[]) => void

/** `batch` is how many were queued together, for telemetry; memory only, so it isn't saved. */
type Job = ResearchJob & { controller: AbortController; batch: number }

const jobs: Job[] = []
let emit: ResearchEmitter = () => {}
let running = false
// Set while the saved list loads, so nothing reads or queues against a half-restored list.
let restoring: Promise<void> = Promise.resolve()
// Bumped on shutdown, so a restore still loading knows the app is quitting.
let generation = 0

const publicJob = ({ controller: _controller, batch: _batch, ...job }: Job): ResearchJob => job

const BATCH = ['1', '2-5', '6+'] as const

function trackEnded(job: Job, outcome: 'ready' | 'failed' | 'cancelled') {
    track('company research ended', { outcome, batch: bucket(job.batch, BATCH) ?? '1' })
}

function changed() {
    const list = jobs.map(publicJob)
    emit(list)
    void writeResearchJobs(list)
}

export async function GetResearchJobs(): Promise<ResearchJob[]> {
    await restoring
    return jobs.map(publicJob)
}

/** At startup: brings back the jobs saved before the last quit or crash and starts the queue. */
export function RestoreResearchJobs(onChange: ResearchEmitter) {
    emit = onChange
    restoring = restore()
    return restoring
}

async function restore() {
    const at = generation
    try {
        await restoreSaved(at)
    } catch (err) {
        // Caught so a bad restore leaves the queue usable rather than every later call rejecting.
        console.error('[research] saved jobs not restored:', err)
    }
}

async function restoreSaved(at: number) {
    const requeued: Job[] = []
    for (const saved of await readResearchJobs()) {
        if (jobs.some((j) => j.companyId === saved.companyId)) continue
        const company = await GetCompany(saved.companyId)
        // A quit mid-restore: going on would start a run, or save a list missing what it dropped.
        if (generation !== at) return
        // A company deleted since has nothing to research or save to.
        if (!company) continue
        const job = {
            ...saved,
            companyName: company.name,
            controller: new AbortController(),
            batch: 1,
        }
        // A run cut off by the quit left nothing behind, and the user asked for it, so it runs again.
        if (job.state === 'running' || job.state === 'queued') {
            const queued: Job = { ...job, state: 'queued', model: null, effort: null, usage: null }
            requeued.push(queued)
            jobs.push(queued)
        } else {
            jobs.push(job)
        }
    }
    // The batches they came in aren't saved, so the ones queued again count as one.
    for (const job of requeued) job.batch = requeued.length
    if (generation !== at) return
    changed()
    void pump()
}

/** Queues each company not already queued or running. A finished job for it is replaced. */
export async function ResearchCompanies(companyIds: unknown, onChange: ResearchEmitter) {
    if (
        !Array.isArray(companyIds) ||
        companyIds.length > MAX_BATCH ||
        !companyIds.every((id) => typeof id === 'string')
    ) {
        throw new AppError('errors.ai.companyResearch.invalidList')
    }
    // Refused here, so a batch that can't run isn't queued to fail one job at a time.
    await prepareAiTask('company-research')
    await restoring
    emit = onChange

    const batch: Job[] = []
    for (const id of new Set(companyIds)) {
        const existing = jobs.findIndex((j) => j.companyId === id)
        if (existing !== -1 && ['queued', 'running'].includes(jobs[existing]!.state)) continue
        const company = await GetCompany(id)
        if (!company) continue
        if (existing !== -1) jobs.splice(existing, 1)
        const job: Job = {
            id: randomUUID(),
            companyId: id,
            companyName: company.name,
            state: 'queued',
            model: null,
            effort: null,
            usage: null,
            controller: new AbortController(),
            batch: 1,
        }
        batch.push(job)
        jobs.push(job)
    }
    for (const job of batch) job.batch = batch.length
    changed()
    void pump()
}

/** Cancels a queued or running job, or dismisses a finished one. */
export function RemoveResearchJob(jobId: string): Promise<void> {
    const at = jobs.findIndex((j) => j.id === jobId)
    if (at !== -1) {
        const job = jobs.splice(at, 1)[0]!
        job.controller.abort()
        changed()
        if (job.state === 'queued' || job.state === 'running') trackEnded(job, 'cancelled')
        else if (job.state === 'ready')
            track('company research reviewed', { result: 'discarded', kept: 'none' })
    }
    return Promise.resolve()
}

// On quit, and between tests: drops every job, so none starts after the running one stops. The
// file keeps the list as it was, for RestoreResearchJobs to bring back.
onAiShutdown(() => {
    generation++
    for (const job of jobs.splice(0)) job.controller.abort()
    emit([])
})

/** Dropped once its proposal is saved. */
export function FinishResearchForCompany(companyId: string) {
    const at = jobs.findIndex((j) => j.companyId === companyId && j.state === 'ready')
    if (at === -1) return
    jobs.splice(at, 1)
    changed()
}

/** Saves the accepted facts, then drops the company's ready job; a failed save keeps it to retry. */
export async function SaveResearch(companyId: string, save: CompanyResearchSave) {
    const job = jobs.find((j) => j.companyId === companyId && j.state === 'ready')
    const company = await SaveCompanyResearch(companyId, save)
    FinishResearchForCompany(companyId)
    if (job?.state === 'ready') {
        track('company research reviewed', { result: 'saved', kept: keptOf(job.proposal, save) })
    }
    return company
}

/** How much of the proposal the save kept, counting each field, each fact and the notes. */
function keptOf(proposal: CompanyResearchProposal, save: CompanyResearchSave) {
    const items = (p: { fields?: unknown; facts?: unknown; notes?: unknown }) =>
        (Array.isArray(p.fields) ? p.fields.length : 0) +
        (Array.isArray(p.facts) ? p.facts.length : 0) +
        (typeof p.notes === 'string' && p.notes.trim() ? 1 : 0)
    const kept = items(save)
    if (kept === 0) return 'none'
    return kept >= items(proposal) ? 'all' : 'some'
}

/**
 * In place, since the run holds the job. Only queued moves to running and running to ready or
 * failed, and the first two carry nothing, so nothing of an earlier state is left behind.
 */
function moveJob(job: Job, outcome: ResearchJobOutcome) {
    Object.assign(job, outcome)
}

async function pump() {
    if (running) return
    const job = jobs.find((j) => j.state === 'queued')
    if (!job) return
    running = true
    moveJob(job, { state: 'running' })
    changed()
    let outcome: 'ready' | 'failed' = 'failed'
    try {
        moveJob(job, { state: 'ready', proposal: await research(job) })
        outcome = 'ready'
    } catch (err) {
        moveJob(job, {
            state: 'failed',
            error:
                err instanceof AppError
                    ? appErrorMessage(err)
                    : { key: 'errors.ai.companyResearch.failed' },
        })
        if (!(err instanceof AppError) && !job.controller.signal.aborted) {
            console.error('[research] run failed:', err)
        }
    } finally {
        running = false
    }
    // A cancelled job is already gone from the list, and counted as cancelled when it went.
    if (!job.controller.signal.aborted) {
        changed()
        trackEnded(job, outcome)
    }
    void pump()
}

/** Writes the model, thinking level and token use onto `job` as they are known. */
async function research(job: Job) {
    const signal = job.controller.signal
    const task = await prepareAiTask('company-research')
    const company = await GetCompany(job.companyId)
    if (!company) throw new AppError('errors.ai.companyResearch.companyDeleted')
    job.model = task.modelLabel
    job.effort = task.usesEffort ? task.effort : null
    // A cancelled or quit job is already gone; saving the list now could drop the rest from the file.
    if (!signal.aborted) changed()

    const request = await readPrompt(PROMPT_DIR, 'request.md')
    const known = new Set(companyFacts(company).map((f) => f.label))
    const text = fillPrompt(request, {
        today: nowIso().slice(0, 10),
        company: companyProfileForPrompt(company),
        missing: RESEARCH_FACT_LABELS.filter((l) => !known.has(l)).join(', ') || 'none',
        fields: JSON.stringify({
            url: company.url,
            reviewsUrl: company.reviewsUrl,
            reviewsRating:
                company.reviewsRating === null ? null : Number(formatRating(company.reviewsRating)),
        }),
    })
    if (signal.aborted) throw new TurnsClosedError()

    const turns = await AiTurns.open(task, {
        onUsage: (usage) => {
            job.usage = usage
            if (!signal.aborted) changed()
        },
        signal,
        timeoutMs: RESEARCH_TIMEOUT_MS,
        timeoutMessage: 'errors.ai.companyResearch.timedOut',
    })
    try {
        return await askParsed(turns, text, RESULT_TAG, (reply) =>
            parseResearchBlock(reply, company),
        )
    } finally {
        job.usage = turns.usage
        turns.close()
    }
}
