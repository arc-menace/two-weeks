// "New resume with AI" (sc-297) in main: the document it makes, and what the first
// turn of that document's chat tells the model (the build's instructions, the jobs the
// user picked, the job description, the page limit). The prompts are the real ones.
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { initPrompts } from '../../../src/main/ai/prompts'
import { CreateResumeBuild, resetResumeBuilds } from '../../../src/main/ai/resumeBuild'
import {
    StartResumeChat,
    StopResumeChat,
    findResumeChat,
    setDraftRenderer,
} from '../../../src/main/ai/resumeChat'
import { renderDraft } from '../../../src/main/ai/resumeChatChecks'
import { shutdownAi } from '../../../src/main/ai/aiTask'
import {
    ReadDocument,
    WriteDocument,
    editFrontMatter,
} from '../../../src/main/documents/documentFiles'
import { initDocumentStore } from '../../../src/main/documents/documentStoreState'
import { CreateStarter } from '../../../src/main/documents/documentTemplates'
import { GetApplicationTracker } from '../../../src/main/handlers/applicationTrackerHandler'
import { parseFrontMatter } from '../../../src/shared/documents'
import type { ResumeBuildInput } from '../../../src/shared/resumeBuild'
import { DEFAULT_VALIDATION_SETTINGS, MAX_PAGES_KEY } from '../../../src/shared/resumeValidation'
import { setupTestDb, testDir } from '../helpers/db'
import { recordUsage } from '../helpers/usage'
import {
    makeApplicationTracker,
    makeCompany,
    makeJobListing,
    makeUser,
    makeWorkExperience,
} from '../helpers/factories'
import { useFakeProvider } from './fakeProvider'

setupTestDb()
const ai = useFakeProvider()

const INPUT: ResumeBuildInput = {
    sourcePath: null,
    name: 'Resume',
    targetRole: 'Platform Engineer',
    maxPages: 2,
    experienceIds: null,
    applicationTrackerId: null,
    jobDescription: null,
}

beforeEach(async () => {
    initPrompts(fileURLToPath(new URL('../../../prompts', import.meta.url)))
    const root = path.join(testDir(), 'resumes')
    await rm(root, { recursive: true, force: true })
    initDocumentStore({
        defaultFolder: root,
        startersFolder: path.resolve('typst-templates/starters'),
        trash: (target) => rm(target, { recursive: true }),
    })
    setDraftRenderer(null)
    resetResumeBuilds()
    await makeUser({ aiFeaturesEnabled: true })
})

afterEach(() => {
    shutdownAi()
    setDraftRenderer(renderDraft)
})

/** Starts the new document's chat with the message the build returned; the model's first message. */
async function firstTurn(input: Partial<ResumeBuildInput> = {}, extra = '') {
    const { file, message } = await CreateResumeBuild({ ...INPUT, ...input })
    const sessionId = crypto.randomUUID()
    await StartResumeChat(
        sessionId,
        { path: file.path, trackerId: null, history: [], message, text: file.content + extra },
        () => {},
    )
    return { file, message, sessionId, sent: ai.last.sent[0]! }
}

describe('making the document', () => {
    it('copies the default resume template into jobs/ with a new id', async () => {
        const master = await CreateStarter('resume')
        const { file } = await CreateResumeBuild(INPUT)
        expect(file.path).toBe('jobs/Resume')
        expect(file.id).not.toBe(master.id)
        expect(parseFrontMatter(file.content).template).toBe(null)
    })

    it('copies the chosen document instead', async () => {
        await CreateStarter('resume')
        const other = await CreateStarter('resume')
        const { file } = await CreateResumeBuild({ ...INPUT, sourcePath: other.path })
        expect(parseFrontMatter(file.content).data?.forkedFrom).toContain(other.id)
    })

    it("puts it in the application's folder, linked, when it is for one", async () => {
        await CreateStarter('resume')
        const company = await makeCompany({ name: 'Globex' })
        const listing = await makeJobListing({ jobTitle: 'SRE', companyId: company.id })
        const tracker = await makeApplicationTracker({ jobListingId: listing.id })
        const { file } = await CreateResumeBuild({ ...INPUT, applicationTrackerId: tracker.id })
        expect(file.path).toBe('jobs/Globex - SRE/Resume')
        expect((await GetApplicationTracker(tracker.id))?.documents).toMatchObject([
            { kind: 'resume', documentId: file.id },
        ])
    })

    it('says what the user asked for in the message the chat opens with', async () => {
        await CreateStarter('resume')
        const { message } = await CreateResumeBuild({ ...INPUT, jobDescription: 'Run k8s.' })
        expect(message).toBe(
            'Build this resume from my journal. Target role: Platform Engineer. At most 2 pages. Aim it at the job description.',
        )
    })

    it.each([
        [{ name: '  ' }, 'Enter a name for the resume.'],
        [{ maxPages: 0 }, 'The page limit must be 1 to 20.'],
        [{ maxPages: 1.5 }, 'The page limit must be 1 to 20.'],
        [{ jobDescription: 'x'.repeat(40_001) }, 'The job description is too long.'],
    ])('refuses %o', async (bad, error) => {
        await CreateStarter('resume')
        await expect(CreateResumeBuild({ ...INPUT, ...bad })).rejects.toThrow(error)
    })

    it('refuses an application that is gone', async () => {
        await CreateStarter('resume')
        await expect(
            CreateResumeBuild({
                ...INPUT,
                applicationTrackerId: '9b2e6d10-4c3a-4f7e-9a8b-1c2d3e4f5a6b',
            }),
        ).rejects.toThrow("That application doesn't exist anymore.")
    })
})

describe("the chat's first turn", () => {
    beforeEach(async () => {
        await CreateStarter('resume')
    })

    it('carries the build instructions after the message, with the role and page limit', async () => {
        const { sent, message } = await firstTurn()
        const at = sent.indexOf(message)
        expect(at).toBeGreaterThan(-1)
        expect(sent.indexOf('Build it now')).toBeGreaterThan(at)
        expect(sent).toContain('- Target role: Platform Engineer')
        expect(sent).toContain('- Page limit: at most 2 pages.')
        expect(sent).toContain('a copy of `Classic Resume`')
        expect(sent).toContain('There is no job listing; aim it at the target role.')
    })

    it("holds the page check to the form's limit", async () => {
        const { sent } = await firstTurn({ maxPages: 3 })
        expect(sent).toContain('the PDF must be at most 3 pages')
    })

    it('sends only the jobs the user picked', async () => {
        const kept = await makeWorkExperience({ title: 'Platform Engineer' })
        await makeWorkExperience({ title: 'Barista' })
        const { sent } = await firstTurn({ experienceIds: [kept.id] })
        expect(sent).toContain('"title": "Platform Engineer"')
        expect(sent).not.toContain('Barista')
        expect(sent).toContain('they left the others out on purpose')
    })

    it('sends every job when none were left out', async () => {
        await makeWorkExperience({ title: 'Barista' })
        const { sent } = await firstTurn()
        expect(sent).toContain('Barista')
    })

    it('sends a pasted job description as the listing', async () => {
        const { sent } = await firstTurn({ jobDescription: 'You will run our Kubernetes fleet.' })
        expect(sent).toContain(
            '<job_listing>\nDescription:\n\nYou will run our Kubernetes fleet.\n</job_listing>',
        )
        expect(sent).toContain('Aim it at the job listing above.')
    })

    it("sends the application's listing when it is for one", async () => {
        const listing = await makeJobListing({
            jobTitle: 'SRE',
            description: 'Own the on-call rotation.',
        })
        const tracker = await makeApplicationTracker({ jobListingId: listing.id })
        const { sent } = await firstTurn({ applicationTrackerId: tracker.id })
        expect(sent).toContain('Job title: SRE')
        expect(sent).toContain('Own the on-call rotation.')
    })

    it('builds once: a later chat on the document is an ordinary one', async () => {
        const { file } = await firstTurn()
        ai.last.reply('Built.')
        await StartResumeChat(
            crypto.randomUUID(),
            { path: file.path, trackerId: null, history: [], message: 'Hi', text: file.content },
            () => {},
        )
        expect(ai.last.sent[0]).not.toContain('Build it now')
        expect(ai.last.sent[0]!.endsWith('Hi')).toBe(true)
    })
})

describe("the form's page limit", () => {
    const limitOf = (content: string) => parseFrontMatter(content).data?.[MAX_PAGES_KEY]

    it('is written to the new document as max-pages, saved', async () => {
        await CreateStarter('resume')
        const { file } = await CreateResumeBuild({ ...INPUT, maxPages: 4 })
        expect(limitOf(file.content)).toBe(4)
        expect(limitOf((await ReadDocument(file.path)).content)).toBe(4)
    })

    it('is written even when it matches Settings', async () => {
        await CreateStarter('resume')
        const { file } = await CreateResumeBuild({
            ...INPUT,
            maxPages: DEFAULT_VALIDATION_SETTINGS.maxPages,
        })
        expect(limitOf(file.content)).toBe(DEFAULT_VALIDATION_SETTINGS.maxPages)
    })

    it("replaces the copied document's own max-pages", async () => {
        await CreateStarter('resume')
        const other = await CreateStarter('resume')
        await editFrontMatter(other.path, [[MAX_PAGES_KEY, '5']])
        const { file } = await CreateResumeBuild({ ...INPUT, sourcePath: other.path, maxPages: 2 })
        expect(limitOf(file.content)).toBe(2)
    })

    it('replaces a copied max-pages written over more than one line', async () => {
        await CreateStarter('resume')
        const other = await CreateStarter('resume')
        const { content } = await ReadDocument(other.path)
        await WriteDocument(other.path, content.replace(/^---\n/, '---\nmax-pages: >\n  5\n'))
        const { file } = await CreateResumeBuild({ ...INPUT, sourcePath: other.path, maxPages: 2 })
        expect(limitOf(file.content)).toBe(2)
    })

    it("is written to a document made in an application's folder", async () => {
        await CreateStarter('resume')
        const tracker = await makeApplicationTracker()
        const { file } = await CreateResumeBuild({
            ...INPUT,
            applicationTrackerId: tracker.id,
            maxPages: 3,
        })
        expect(limitOf(file.content)).toBe(3)
    })

    it('holds the chat to it after the build has been taken, as a restart would', async () => {
        await CreateStarter('resume')
        const { file } = await CreateResumeBuild({ ...INPUT, maxPages: 3 })
        resetResumeBuilds()
        await StartResumeChat(
            crypto.randomUUID(),
            { path: file.path, trackerId: null, history: [], message: 'Hi', text: file.content },
            () => {},
        )
        expect(ai.last.sent[0]).toContain('the PDF must be at most 3 pages')
    })
})

describe('usage events', () => {
    beforeEach(async () => {
        await CreateStarter('resume')
    })

    it('counts the document as made by an AI build', async () => {
        const usage = recordUsage()
        await CreateResumeBuild(INPUT)
        expect(usage.sent()).toEqual([
            {
                name: 'document created',
                props: { kind: 'resume', source: 'ai-build', origin: 'app' },
            },
        ])
    })

    it("counts one built for an application as linked by AI tailoring, not as the application's own", async () => {
        const tracker = await makeApplicationTracker()
        const usage = recordUsage()
        await CreateResumeBuild({ ...INPUT, applicationTrackerId: tracker.id })
        expect(usage.sent()).toEqual([
            {
                name: 'document created',
                props: { kind: 'resume', source: 'ai-build', origin: 'app' },
            },
            {
                name: 'document linked',
                props: { kind: 'resume', how: 'tailor_ai', origin: 'app' },
            },
        ])
    })

    it("counts a build done when its first reply ends, with the built resume's pages", async () => {
        setDraftRenderer(() => Promise.resolve({ ok: true, pages: 4, bytes: 1000 }))
        const usage = recordUsage()
        const { file } = await firstTurn({}, '\n- Old line\n')
        ai.last.reply(
            '<edit>\n<find>\n- Old line\n</find>\n<replace>\n- New line\n</replace>\n</edit>',
        )
        await findResumeChat(file.id!)?.checked
        expect(usage.named('ai resume build')).toEqual([
            { outcome: 'done', job: 'none', pages: '3+', origin: 'app' },
        ])
    })

    it('leaves pages out when nothing rendered the result', async () => {
        const usage = recordUsage()
        await firstTurn()
        ai.last.reply('Built.')
        expect(usage.named('ai resume build')).toEqual([
            { outcome: 'done', job: 'none', pages: 'unknown', origin: 'app' },
        ])
    })

    it('says where the job description came from', async () => {
        const tracker = await makeApplicationTracker()
        const jobs = []
        for (const input of [
            { jobDescription: 'Run k8s.' },
            { applicationTrackerId: tracker.id },
            { jobDescription: 'Run k8s.', applicationTrackerId: tracker.id },
        ]) {
            const usage = recordUsage()
            await firstTurn(input)
            ai.last.reply('Built.')
            jobs.push(usage.named('ai resume build')[0]?.job)
        }
        expect(jobs).toEqual(['pasted', 'application', 'pasted'])
    })

    it('counts a first reply that errors as failed', async () => {
        const usage = recordUsage()
        await firstTurn()
        ai.last.fail('overloaded')
        expect(usage.named('ai resume build')).toEqual([
            { outcome: 'failed', job: 'none', pages: 'unknown', origin: 'app' },
        ])
    })

    it('counts a build stopped during its first reply as stopped', async () => {
        const usage = recordUsage()
        const { sessionId } = await firstTurn()
        await StopResumeChat(sessionId)
        expect(usage.named('ai resume build')).toEqual([
            { outcome: 'stopped', job: 'none', pages: 'unknown', origin: 'app' },
        ])
    })

    it('counts a build whose chat never started as failed', async () => {
        const { file, message } = await CreateResumeBuild(INPUT)
        ai.startError = new Error('spawn failed')
        const usage = recordUsage()
        await expect(
            StartResumeChat(
                crypto.randomUUID(),
                { path: file.path, trackerId: null, history: [], message, text: file.content },
                () => {},
            ),
        ).rejects.toThrow()
        expect(usage.named('ai resume build')).toEqual([
            { outcome: 'failed', job: 'none', pages: 'unknown', origin: 'app' },
        ])
    })

    it('counts only the first reply, and no ordinary chat', async () => {
        const usage = recordUsage()
        const { sessionId, file } = await firstTurn()
        ai.last.reply('Built.')
        await StopResumeChat(sessionId)
        await StartResumeChat(
            crypto.randomUUID(),
            { path: file.path, trackerId: null, history: [], message: 'Hi', text: file.content },
            () => {},
        )
        ai.last.reply('Hello.')
        expect(usage.named('ai resume build')).toHaveLength(1)
    })
})
