// Company research's queue (sc-82), on the fake provider: one run at a time in order, cancel
// and dismiss, a failure that doesn't stop the rest, the session it asks for, and the saved list
// a restart brings back (sc-528).
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeAll, beforeEach, describe, expect, inject, it, vi } from 'vitest'
import {
    GetResearchJobs,
    RemoveResearchJob,
    ResearchCompanies,
    RestoreResearchJobs,
    SaveResearch,
} from '../../../src/main/ai/companyResearch'
import { shutdownAi } from '../../../src/main/ai/aiTask'
import { initPrompts } from '../../../src/main/ai/prompts'
import { initResearchJobsFile, researchJobsSettled } from '../../../src/main/ai/researchJobsFile'
import { AppError } from '../../../src/main/handlers/shared'
import type { ResearchJob } from '../../../src/shared/companyResearch'
import { setupTestDb } from '../helpers/db'
import {
    isoDaysFromNow,
    makeApplicationTracker,
    makeCompany,
    makeJobListing,
    makeUser,
    setUser,
} from '../helpers/factories'
import { recordUsage } from '../helpers/usage'
import { useFakeProvider } from './fakeProvider'
import { tm } from '../../../src/i18n'

setupTestDb()
const ai = useFakeProvider()

const NEWS = { title: 'Acme raises $40M', url: 'https://news.example/acme' }
const ANSWER = `<research>${JSON.stringify({
    sources: [NEWS],
    facts: [{ label: 'Funding', value: 'Series B, $40M total', source: NEWS.url }],
    notes: '- Raised a Series B',
})}</research>`

let emitted: ResearchJob[][] = []
const emit = (jobs: ResearchJob[]) => emitted.push(jobs)
const states = async () => (await GetResearchJobs()).map((j) => `${j.companyName}:${j.state}`)
/** The job, which must be in `state`, as a job of that state. */
function inState<S extends ResearchJob['state']>(job: ResearchJob | undefined, state: S) {
    expect(job?.state).toBe(state)
    return job as Extract<ResearchJob, { state: S }>
}

const started = (count: number) => vi.waitFor(() => expect(ai.sessions).toHaveLength(count))

let dir: string
let jobsFile: string
let fileCount = 0

beforeAll(async () => {
    dir = await mkdtemp(path.join(inject('testRunDir'), 'research-jobs-'))
})

beforeEach(async () => {
    initPrompts(fileURLToPath(new URL('../../../prompts', import.meta.url)))
    // A file per test, so one test's list is never the next one's restart.
    jobsFile = path.join(dir, `jobs-${++fileCount}.json`)
    initResearchJobsFile(jobsFile)
    ai.capabilities.webTools = true
    emitted = []
    await makeUser({ aiFeaturesEnabled: true, aiWebSearchEnabled: true })
})

afterEach(async () => {
    shutdownAi()
    await researchJobsSettled()
})

/** Quits as the app does, then starts again from the saved list. */
async function restart() {
    shutdownAi()
    await researchJobsSettled()
    emitted = []
    await RestoreResearchJobs(emit)
}

describe('ResearchCompanies', () => {
    it('runs one company at a time, in order', async () => {
        const a = await makeCompany({ name: 'A' })
        const b = await makeCompany({ name: 'B' })
        await ResearchCompanies([a.id, b.id], emit)

        await started(1)
        expect(await states()).toEqual(['A:running', 'B:queued'])

        ai.last.reply(ANSWER)
        await started(2)
        expect(await states()).toEqual(['A:ready', 'B:running'])
        const done = inState((await GetResearchJobs())[0], 'ready')
        expect(done.proposal.facts).toMatchObject([{ label: 'Funding' }])
        expect(done.proposal.notes).toBe('- Raised a Series B')
    })

    it('asks for a web session on the research model and thinking level', async () => {
        await setUser({ researchAiEffort: 'high', researchAiModel: 'fake-large' })
        const company = await makeCompany({ name: 'Acme' })
        await ResearchCompanies([company.id], emit)

        await started(1)
        expect(ai.last.options).toMatchObject({ tools: 'web', model: 'fake-large', effort: 'high' })
        expect((await GetResearchJobs())[0]).toMatchObject({ model: 'Fake Large', effort: 'high' })
    })

    // A web session could be led by a fetched page to send out what it holds (sc-232).
    it("sends the company's own fields and facts, never the user's notes or applications", async () => {
        const company = await makeCompany({
            name: 'Acme',
            url: 'https://acme.example',
            phone: '(303) 555-0100',
            reviewsUrl: 'https://reviews.example/acme',
            description: 'Recruiter Dana said the offer would be 180k.',
        })
        const agency = await makeCompany({ name: 'Hire Co' })
        const direct = await makeJobListing({
            companyId: company.id,
            jobTitle: 'Staff Engineer',
            location: 'Remote',
        })
        const viaAgency = await makeJobListing({
            companyId: agency.id,
            hirerId: company.id,
            jobTitle: 'Platform Lead',
        })
        await makeApplicationTracker({ jobListingId: direct.id })
        await makeApplicationTracker({ jobListingId: viaAgency.id })
        await ResearchCompanies([company.id], emit)

        await started(1)
        const request = ai.last.sent.join('\n')
        expect(request).toContain('<company>\n{"name":"Acme","url":"https://acme.example"')
        expect(request).toContain('"reviewsUrl":"https://reviews.example/acme"')
        for (const secret of [
            'Dana',
            '180k',
            '555-0100',
            'Staff Engineer',
            'Platform Lead',
            'Hire Co',
            'Remote',
        ])
            expect(request).not.toContain(secret)
    })

    it('records the tokens the run used, and no thinking level for a model without one', async () => {
        const company = await makeCompany({ name: 'A' })
        await ResearchCompanies([company.id], emit)
        await started(1)
        ai.last.reply('no block', { end: { usage: { inputTokens: 900, outputTokens: 40 } } })
        await vi.waitFor(() => expect(ai.last.sent).toHaveLength(2))
        ai.last.reply(ANSWER, { end: { usage: { inputTokens: 1000, outputTokens: 60 } } })
        await vi.waitFor(async () => expect(await states()).toEqual(['A:ready']))
        expect((await GetResearchJobs())[0]).toMatchObject({
            model: 'Fake Small',
            effort: null,
            usage: { inputTokens: 1900, outputTokens: 100 },
        })
    })

    it('pushes the tokens while the run is going', async () => {
        const company = await makeCompany({ name: 'A' })
        await ResearchCompanies([company.id], emit)
        await started(1)
        ai.last.handlers.onTurnUsage!({ inputTokens: 300, outputTokens: 10 })
        expect(emitted.at(-1)?.[0]).toMatchObject({
            state: 'running',
            usage: { inputTokens: 300, outputTokens: 10 },
        })
    })

    it('queues a company once, and replaces a finished job for it', async () => {
        const company = await makeCompany({ name: 'A' })
        await ResearchCompanies([company.id, company.id], emit)
        await ResearchCompanies([company.id], emit)
        await started(1)
        expect(await states()).toEqual(['A:running'])

        ai.last.reply(ANSWER)
        await vi.waitFor(async () => expect(await states()).toEqual(['A:ready']))
        await ResearchCompanies([company.id], emit)
        await started(2)
        expect(await states()).toEqual(['A:running'])
    })

    it('skips a deleted company', async () => {
        const gone = await makeCompany({ objectDeleted: isoDaysFromNow(-1) })
        await ResearchCompanies([gone.id], emit)
        expect(await GetResearchJobs()).toEqual([])
    })

    it('pushes the job list on every change', async () => {
        const company = await makeCompany({ name: 'A' })
        await ResearchCompanies([company.id], emit)
        await started(1)
        ai.last.reply(ANSWER)
        await vi.waitFor(() => expect(emitted.at(-1)?.[0]?.state).toBe('ready'))
        // Running twice: once when it starts, again when its model is known.
        expect(emitted.map((jobs) => jobs.map((j) => [j.state, j.model]))).toEqual([
            [['queued', null]],
            [['running', null]],
            [['running', 'Fake Small']],
            [['ready', 'Fake Small']],
        ])
    })

    it('refuses when AI features are off', async () => {
        await setUser({ aiFeaturesEnabled: false })
        const company = await makeCompany()
        await expect(ResearchCompanies([company.id], emit)).rejects.toThrow(
            'AI features are turned off.',
        )
    })

    it('refuses when web search is off', async () => {
        await setUser({ aiWebSearchEnabled: false })
        const company = await makeCompany()
        await expect(ResearchCompanies([company.id], emit)).rejects.toThrow(
            'Web search is turned off.',
        )
        expect(ai.starts).toBe(0)
    })

    it('refuses a provider that cannot search the web', async () => {
        ai.capabilities.webTools = false
        const company = await makeCompany()
        await expect(ResearchCompanies([company.id], emit)).rejects.toThrow(AppError)
        expect(ai.starts).toBe(0)
    })

    it('refuses anything but a list of ids', async () => {
        await expect(ResearchCompanies('c1', emit)).rejects.toThrow('Invalid company list.')
        await expect(ResearchCompanies([1], emit)).rejects.toThrow('Invalid company list.')
    })
})

describe('quitting', () => {
    it('stops the running job and drops the queue, so nothing waiting starts after it', async () => {
        const a = await makeCompany({ name: 'A' })
        const b = await makeCompany({ name: 'B' })
        await ResearchCompanies([a.id, b.id], emit)
        await started(1)

        shutdownAi()
        expect(ai.last.stopped).toBe(true)
        expect(await GetResearchJobs()).toEqual([])
        expect(emitted.at(-1)).toEqual([])

        // The next run is the next thing queued, not the job that was waiting.
        const c = await makeCompany({ name: 'C' })
        await ResearchCompanies([c.id], emit)
        await started(2)
        expect(await states()).toEqual(['C:running'])
    })
})

describe('failures', () => {
    it("marks a failed turn's job failed and goes on to the next", async () => {
        const a = await makeCompany({ name: 'A' })
        const b = await makeCompany({ name: 'B' })
        await ResearchCompanies([a.id, b.id], emit)
        await started(1)
        ai.last.fail('overloaded')

        await started(2)
        ai.last.reply(ANSWER)
        await vi.waitFor(async () => expect(await states()).toEqual(['A:failed', 'B:ready']))
        const failed = inState((await GetResearchJobs())[0], 'failed')
        expect(tm(failed.error)).toBe('[fake] overloaded (try again)')
    })

    it('fails a job whose answer still cannot be read after the fixes', async () => {
        const company = await makeCompany({ name: 'A' })
        ai.script = [() => 'no block', () => 'still none', () => 'nope']
        await ResearchCompanies([company.id], emit)
        await vi.waitFor(async () => expect(await states()).toEqual(['A:failed']))
        expect(ai.last.sent).toHaveLength(3)
        const { error } = inState((await GetResearchJobs())[0], 'failed')
        expect(tm(error)).toMatch(/couldn't be read/)
    })
})

describe('RemoveResearchJob', () => {
    it('cancels a queued job before it starts', async () => {
        const a = await makeCompany({ name: 'A' })
        const b = await makeCompany({ name: 'B' })
        await ResearchCompanies([a.id, b.id], emit)
        await started(1)
        const queued = (await GetResearchJobs())[1]!
        await RemoveResearchJob(queued.id)

        ai.last.reply(ANSWER)
        await vi.waitFor(async () => expect(await states()).toEqual(['A:ready']))
        expect(ai.sessions).toHaveLength(1)
    })

    it('stops the running job mid-batch and starts the next', async () => {
        const a = await makeCompany({ name: 'A' })
        const b = await makeCompany({ name: 'B' })
        await ResearchCompanies([a.id, b.id], emit)
        await started(1)
        const running = (await GetResearchJobs())[0]!
        await RemoveResearchJob(running.id)

        expect(ai.sessions[0]!.stopped).toBe(true)
        await started(2)
        expect(await states()).toEqual(['B:running'])
    })

    it('dismisses a finished job', async () => {
        const company = await makeCompany({ name: 'A' })
        await ResearchCompanies([company.id], emit)
        await started(1)
        ai.last.reply(ANSWER)
        await vi.waitFor(async () => expect(await states()).toEqual(['A:ready']))

        await RemoveResearchJob((await GetResearchJobs())[0]!.id)
        expect(await GetResearchJobs()).toEqual([])
    })
})

describe('SaveResearch', () => {
    async function ready(name: string) {
        const company = await makeCompany({ name })
        await ResearchCompanies([company.id], emit)
        await started(1)
        ai.last.reply(ANSWER)
        await vi.waitFor(async () => expect(await states()).toEqual([`${name}:ready`]))
        return company
    }

    it('saves the notes and drops the ready job', async () => {
        const company = await ready('A')
        const saved = await SaveResearch(company.id, {
            fields: [],
            facts: [],
            notes: '- Raised a Series B',
        })
        expect(saved.description).toContain('- Raised a Series B')
        expect(await GetResearchJobs()).toEqual([])
        expect(emitted.at(-1)).toEqual([])
    })

    it('keeps the job when the save fails, so it can be tried again', async () => {
        const company = await ready('A')
        const bad = { field: 'url', value: 'javascript:alert(1)', current: null, reason: '' }
        await expect(
            SaveResearch(company.id, { fields: [bad as never], facts: [], notes: null }),
        ).rejects.toThrow(AppError)
        expect(await states()).toEqual(['A:ready'])
    })
})

describe('restarting', () => {
    it('brings back a ready proposal and the queue, and runs again the job the quit cut off', async () => {
        const a = await makeCompany({ name: 'A' })
        const b = await makeCompany({ name: 'B' })
        const c = await makeCompany({ name: 'C' })
        await ResearchCompanies([a.id, b.id, c.id], emit)
        await started(1)
        ai.last.reply(ANSWER)
        await started(2)
        expect(await states()).toEqual(['A:ready', 'B:running', 'C:queued'])

        await restart()
        await started(3)
        expect(await states()).toEqual(['A:ready', 'B:running', 'C:queued'])
        expect(inState((await GetResearchJobs())[0], 'ready').proposal.notes).toBe(
            '- Raised a Series B',
        )
        expect(emitted[0]!.map((j) => j.state)).toEqual(['ready', 'queued', 'queued'])
    })

    it('keeps a failed job and its error', async () => {
        const company = await makeCompany({ name: 'A' })
        await ResearchCompanies([company.id], emit)
        await started(1)
        ai.last.fail('overloaded')
        await vi.waitFor(async () => expect(await states()).toEqual(['A:failed']))

        await restart()
        const job = inState((await GetResearchJobs())[0], 'failed')
        expect(tm(job.error)).toBe('[fake] overloaded (try again)')
        expect(ai.sessions).toHaveLength(1)
    })

    it('forgets a proposal once it is saved or dismissed', async () => {
        const a = await makeCompany({ name: 'A' })
        const b = await makeCompany({ name: 'B' })
        await ResearchCompanies([a.id, b.id], emit)
        await started(1)
        ai.last.reply(ANSWER)
        await started(2)
        ai.last.reply(ANSWER)
        await vi.waitFor(async () => expect(await states()).toEqual(['A:ready', 'B:ready']))

        await SaveResearch(a.id, { fields: [], facts: [], notes: null })
        await RemoveResearchJob((await GetResearchJobs())[0]!.id)
        await restart()
        expect(await GetResearchJobs()).toEqual([])
    })

    it("drops a job whose company was deleted since, and takes the company's new name", async () => {
        const kept = await makeCompany({ name: 'Old name' })
        const gone = await makeCompany({ name: 'Gone' })
        await ResearchCompanies([kept.id, gone.id], emit)
        await started(1)
        ai.last.reply(ANSWER)
        await started(2)
        shutdownAi()
        await researchJobsSettled()
        const saved = JSON.parse(await readFile(jobsFile, 'utf8')) as { jobs: ResearchJob[] }
        saved.jobs[0]!.companyName = 'Stale'
        saved.jobs[1]!.companyId = 'no-such-company'
        await writeFile(jobsFile, JSON.stringify(saved))

        await RestoreResearchJobs(emit)
        expect(await states()).toEqual(['Old name:ready'])
    })

    it('starts empty from a missing or unreadable file, and skips a bad entry', async () => {
        await RestoreResearchJobs(emit)
        expect(await GetResearchJobs()).toEqual([])

        const company = await makeCompany({ name: 'A' })
        // The restore saves the list it ended with; let that land before writing over it.
        await researchJobsSettled()
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        await writeFile(jobsFile, '{ not json')
        await RestoreResearchJobs(emit)
        expect(await GetResearchJobs()).toEqual([])
        expect(warn).toHaveBeenCalledOnce()
        warn.mockRestore()
        await researchJobsSettled()

        const job = { id: 'j1', companyId: company.id, companyName: 'A', state: 'queued' }
        const noProposal = { ...job, id: 'j2', state: 'ready', proposal: null }
        await writeFile(
            jobsFile,
            JSON.stringify({ version: 1, jobs: [{ id: 3 }, noProposal, job] }),
        )
        await RestoreResearchJobs(emit)
        await started(1)
        expect(await states()).toEqual(['A:running'])
    })

    it('reads back only what each state carries', async () => {
        const [a, b] = [await makeCompany({ name: 'A' }), await makeCompany({ name: 'B' })]
        await researchJobsSettled()
        const proposal = { fields: [], facts: [], notes: 'kept', sources: [] }
        const error = { key: 'errors.ai.companyResearch.timedOut' }
        await writeFile(
            jobsFile,
            JSON.stringify({
                version: 1,
                jobs: [
                    // A failed job saved with no error, and with a proposal it can't have.
                    { id: 'j1', companyId: a.id, state: 'failed', proposal, error: null },
                    { id: 'j2', companyId: b.id, state: 'ready', proposal, error },
                ],
            }),
        )
        await RestoreResearchJobs(emit)
        const [failed, ready] = await GetResearchJobs()
        expect(failed).not.toHaveProperty('proposal')
        expect(failed).toMatchObject({ error: { key: 'errors.ai.companyResearch.failed' } })
        expect(ready).not.toHaveProperty('error')
        expect(ready).toMatchObject({ proposal: { notes: 'kept' } })
    })

    it('stops restoring at a quit, starting nothing and keeping the saved list', async () => {
        const company = await makeCompany({ name: 'A' })
        const job = { id: 'j1', companyId: company.id, companyName: 'A', state: 'queued' }
        const saved = JSON.stringify({ version: 1, jobs: [job] })
        await writeFile(jobsFile, saved)

        const restoring = RestoreResearchJobs(emit)
        shutdownAi()
        await restoring
        await researchJobsSettled()
        expect(await GetResearchJobs()).toEqual([])
        expect(ai.sessions).toHaveLength(0)
        expect(await readFile(jobsFile, 'utf8')).toBe(saved)
    })

    it('waits for the saved list before queueing, so a company is not queued twice', async () => {
        const company = await makeCompany({ name: 'A' })
        await ResearchCompanies([company.id], emit)
        await started(1)
        shutdownAi()
        await researchJobsSettled()

        const restoring = RestoreResearchJobs(emit)
        await ResearchCompanies([company.id], emit)
        await restoring
        await started(2)
        expect(await states()).toEqual(['A:running'])
    })
})

describe('usage events', () => {
    it('counts each finished run as ready or failed, with the size of the batch it came in', async () => {
        const usage = recordUsage()
        const a = await makeCompany({ name: 'A' })
        const b = await makeCompany({ name: 'B' })
        await ResearchCompanies([a.id, b.id], emit)
        await started(1)
        ai.last.fail('overloaded')
        await started(2)
        ai.last.reply(ANSWER)
        await vi.waitFor(async () => expect(await states()).toEqual(['A:failed', 'B:ready']))

        expect(usage.named('company research ended')).toEqual([
            { outcome: 'failed', batch: '2-5', origin: 'app' },
            { outcome: 'ready', batch: '2-5', origin: 'app' },
        ])
    })

    it('counts a queued or running job removed as cancelled, once', async () => {
        const usage = recordUsage()
        const a = await makeCompany({ name: 'A' })
        const b = await makeCompany({ name: 'B' })
        await ResearchCompanies([a.id, b.id], emit)
        await started(1)
        const [running, queued] = await GetResearchJobs()
        await RemoveResearchJob(queued!.id)
        await RemoveResearchJob(running!.id)
        await researchJobsSettled()

        expect(usage.named('company research ended')).toEqual([
            { outcome: 'cancelled', batch: '2-5', origin: 'app' },
            { outcome: 'cancelled', batch: '2-5', origin: 'app' },
        ])
    })

    it('counts a company queued alone as a batch of one', async () => {
        const usage = recordUsage()
        const company = await makeCompany({ name: 'A' })
        await ResearchCompanies([company.id], emit)
        await started(1)
        ai.last.reply(ANSWER)
        await vi.waitFor(() => expect(usage.named('company research ended')).toHaveLength(1))
        expect(usage.named('company research ended')[0]).toMatchObject({ batch: '1' })
    })

    describe('reviewing a proposal of one fact and notes', () => {
        async function ready() {
            const company = await makeCompany({ name: 'A' })
            await ResearchCompanies([company.id], emit)
            await started(1)
            ai.last.reply(ANSWER)
            await vi.waitFor(async () => expect(await states()).toEqual(['A:ready']))
            return company
        }
        const fact = { label: 'Funding' as const, value: 'Series B', source: NEWS }

        it.each([
            ['all', [fact], '- Raised a Series B'],
            ['some', [], '- Raised a Series B'],
            ['none', [], null],
        ])('a save keeping %s of it', async (kept, facts, notes) => {
            const company = await ready()
            const usage = recordUsage()
            await SaveResearch(company.id, { fields: [], facts, notes })
            expect(usage.named('company research reviewed')).toEqual([
                { result: 'saved', kept, origin: 'app' },
            ])
        })

        it('sends nothing for a save that fails', async () => {
            const company = await ready()
            const usage = recordUsage()
            const bad = { field: 'url', value: 'javascript:alert(1)', current: null, reason: '' }
            await expect(
                SaveResearch(company.id, { fields: [bad as never], facts: [], notes: null }),
            ).rejects.toThrow(AppError)
            expect(usage.named('company research reviewed')).toEqual([])
        })

        it('counts a dismissal as discarded, keeping nothing', async () => {
            await ready()
            const usage = recordUsage()
            await RemoveResearchJob((await GetResearchJobs())[0]!.id)
            expect(usage.named('company research reviewed')).toEqual([
                { result: 'discarded', kept: 'none', origin: 'app' },
            ])
            expect(usage.named('company research ended')).toEqual([])
        })
    })
})
