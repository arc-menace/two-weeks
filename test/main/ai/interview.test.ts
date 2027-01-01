// The work-experience interview orchestration, on the fake AI provider the test
// drives. Guards what the renderer relies on: the events it receives and their
// order, the working copy the model's update blocks and the user's edits build,
// the retry loop for changes that could not be applied, the one-turn-at-a-time
// rule, turn errors worded by the provider, and untrusted input checked at the
// door. The prompts are the real ones from the repo's prompts/ folder.
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { t } from '../../../src/i18n'
import { initPrompts } from '../../../src/main/ai/prompts'
import {
    DeleteInterview,
    EditInterview,
    FinishInterview,
    GetOpenInterview,
    PurgeInterviews,
    SendInterviewMessage,
    StartInterview,
    StopInterview,
    SyncInterviewForm,
} from '../../../src/main/ai/interview'
import { shutdownAi } from '../../../src/main/ai/aiTask'
import { setAiTraceSink } from '../../../src/main/ai/aiTrace'
import type { AiTraceEvent } from '../../../src/shared/aiTrace'
import {
    readTranscript,
    transcriptsSettled,
    writeTranscript,
    type InterviewTranscript,
} from '../../../src/main/ai/interviewTranscripts'
import { UpdateWorkExperience } from '../../../src/main/handlers/workExperienceHandler'
import {
    MAX_INTERVIEW_MESSAGE_LENGTH,
    type InterviewEvent,
    type InterviewExperienceFields,
    type InterviewStartOptions,
} from '../../../src/shared/ai'
import { useFakeClock, useRealClock } from '../helpers/clock'
import { recordUsage } from '../helpers/usage'
import { setupTestDb } from '../helpers/db'
import {
    isoDaysFromNow,
    makeAward,
    makeCertification,
    makeCompany,
    makeEducation,
    makeJournalEntry,
    makeSkill,
    makeUser,
    makeWorkExperience,
    setUser,
    tagRow,
} from '../helpers/factories'
import {
    FAKE_NOT_INSTALLED,
    shown,
    tracedReplies,
    tracedTurns,
    useFakeProvider,
} from './fakeProvider'
import { CANARY } from '../../../src/main/ai/canary'

/** These interviews are on jobs, so their fields are a job's. */
const job = (fields: unknown) => fields as InterviewExperienceFields | null | undefined

setupTestDb()
const ai = useFakeProvider()

const PROMPTS = fileURLToPath(
    new URL('../../../prompts/work-experience-interview', import.meta.url),
)
const prompt = async (name: string) => (await readFile(path.join(PROMPTS, name), 'utf8')).trim()
const shared = async (name: string) =>
    (await readFile(path.join(PROMPTS, '..', 'shared', name), 'utf8')).trim()

const send = (id: string, text: unknown) => SendInterviewMessage(id, text as string)

const ID = '3f0c7a52-9d1e-4b1a-8c55-0a1b2c3d4e5f'
const OTHER_ID = '9b2e6d10-4c3a-4f7e-9a8b-1c2d3e4f5a6b'

const OPTIONS = {
    model: 'fake-large',
    effort: 'low',
    target: { kind: 'job', id: null },
    draft: {
        title: 'Engineer',
        companyName: 'Acme',
        startMonth: '2021-03',
        endMonth: null,
        current: true,
        description: null,
        tags: [],
    },
} satisfies InterviewStartOptions

const block = (changes: unknown[]) =>
    `<work_experience_update>${JSON.stringify(changes)}</work_experience_update>`
const GOOD_BLOCK = block([{ op: 'set', fields: { title: 'Staff Engineer' } }])
const BAD_BLOCK = block([{ op: 'set', fields: { title: '' } }])
const UNCLOSED_BLOCK = `<work_experience_update>[{"op":"set","fields":{"title":"x"}}]`

/** The working copy a new job's interview starts from, with OPTIONS. */
const START_COPY = { subject: OPTIONS.draft, entries: [] }

beforeEach(async () => {
    initPrompts(PROMPTS.replace(/[\\/]work-experience-interview$/, ''))
    await makeUser({ aiFeaturesEnabled: true })
})

afterEach(() => {
    shutdownAi()
})

/** Starts an interview and returns the events it emits and its fake session. */
async function begin(id = ID, options: InterviewStartOptions = OPTIONS) {
    const events: InterviewEvent[] = []
    await StartInterview(id, options, (event) => events.push(shown(event)))
    // The working copy the session starts with; the tests below look past it.
    const startEvents = events.splice(0)
    const cli = ai.last
    return {
        events,
        startEvents,
        cli,
        /** The model streams `text` and finishes the turn. */
        reply: (text: string) => cli.reply(text),
        fail: (message: string | null) => cli.fail(message),
        crash: (message: string) => cli.exit(message),
        types: () => events.map((e) => e.type),
    }
}

type Interview = Awaited<ReturnType<typeof begin>>

/** An interview that has had its opening turn answered, ready for the user's reply. */
async function idle(id = ID): Promise<Interview> {
    const run = await begin(id)
    run.reply('Hi! First question?')
    return run
}

/**
 * An interview the user has answered once, with the model replying: the opening may not
 * change the draft, so blocks are tested from here. Events and sent text start empty.
 */
async function answered(id = ID, options: InterviewStartOptions = OPTIONS): Promise<Interview> {
    const run = await begin(id, options)
    run.reply('Hi! First question?')
    await send(id, 'my answer')
    run.events.splice(0)
    run.cli.sent.splice(0)
    return run
}

describe('starting an interview', () => {
    it('sends an opening message built from the draft, the user and the date', async () => {
        await setUser({ firstName: 'Priya' })
        useFakeClock(new Date(2026, 2, 15, 12))
        const run = await begin()

        expect(run.cli.sent).toHaveLength(1)
        const [opening] = run.cli.sent
        expect(opening).toContain('The user is Priya. It is currently 2026-03.')
        expect(opening).toContain(await prompt('start.md'))
        const draft = /<draft>\n([\s\S]*?)\n<\/draft>/.exec(opening!)?.[1]
        expect(JSON.parse(draft!)).toEqual({ ...OPTIONS.draft, entries: [] })
        expect(opening).not.toContain('{{')
    })

    it('gives the opening the journal background, without email or phone', async () => {
        await setUser({
            firstName: 'Priya',
            email: 'priya@example.com',
            phone: '555-0100',
            location: 'Denver, CO',
            links: JSON.stringify([{ label: 'GitHub', url: 'github.com/priya' }]),
            journalNotes: 'Wants to stay remote.',
        })
        const school = await makeEducation({ school: 'CU Boulder', degree: 'B.S.' })
        await tagRow({ educationId: school.id }, 'Java')
        await makeCertification({ name: 'CKA', issuedMonth: '2024-02' })
        await makeAward({ name: 'Hackathon winner', receivedMonth: '2023-05' })
        const reader = await makeJournalEntry({ title: 'Feed reader', startMonth: '2020-03' })
        await tagRow({ journalEntryId: reader.id }, 'Rust')
        const job = await makeWorkExperience()
        await makeJournalEntry({ title: 'A job highlight', workExperienceId: job.id })
        await makeSkill({ name: 'Go', yearsOfExperience: 4, note: 'Backend services' })
        const run = await begin()

        const [opening] = run.cli.sent
        const background = /<background>\n([\s\S]*?)\n<\/background>/.exec(opening!)?.[1]
        expect(JSON.parse(background!)).toEqual({
            location: 'Denver, CO',
            links: [{ label: 'GitHub', url: 'github.com/priya' }],
            education: [
                {
                    school: 'CU Boulder',
                    degree: 'B.S.',
                    fieldOfStudy: null,
                    startMonth: null,
                    endMonth: null,
                    graduated: true,
                    tags: ['Java'],
                },
            ],
            certifications: [
                { name: 'CKA', issuer: null, issuedMonth: '2024-02', expiresMonth: null, tags: [] },
            ],
            awards: [
                {
                    name: 'Hackathon winner',
                    issuer: null,
                    receivedMonth: '2023-05',
                    forThisJob: false,
                    description: null,
                    tags: [],
                },
            ],
            otherHighlights: [
                {
                    type: 'project',
                    title: 'Feed reader',
                    startMonth: '2020-03',
                    endMonth: null,
                    description: null,
                    tags: ['Rust'],
                },
            ],
            notes: 'Wants to stay remote.',
            skills: [{ name: 'Go', years: 4, note: 'Backend services' }],
        })
        expect(opening).not.toContain('priya@example.com')
        expect(opening).not.toContain('555-0100')
    })

    it('calls the user "the user" when there is no first name', async () => {
        await setUser({ firstName: null })
        const without = await begin()
        expect(without.cli.sent[0]).toContain('The user is the user.')
        await StopInterview(ID)

        await setUser({ firstName: '   ' })
        const blank = await begin()
        expect(blank.cli.sent[0]).toContain('The user is the user.')
    })

    it('starts a session with the chosen model and effort and the system prompt', async () => {
        const run = await begin(ID, { ...OPTIONS, model: 'fake-small', effort: 'max' })
        expect(run.cli.options).toEqual({
            model: 'fake-small',
            effort: 'max',
            systemPrompt: [
                await prompt('system.md'),
                await shared('writing-rules.md'),
                await shared('tagged-input.md'),
                await prompt('update-format.md'),
                await shared('canary.md'),
            ].join('\n\n'),
            feature: 'work-experience-interview',
        })
    })

    it('re-checks the draft: trims, nulls what is invalid and drops what is not the right type', async () => {
        const draft = {
            title: '  Staff Engineer  ',
            companyName: '   ',
            startMonth: '2020-13',
            endMonth: '2022-06',
            current: 'yes',
            description: 42,
            tags: [' Go ', 'go', 'Rust', ''],
        }
        const run = await begin(ID, { ...OPTIONS, draft: draft as never })
        const sent = /<draft>\n([\s\S]*?)\n<\/draft>/.exec(run.cli.sent[0]!)?.[1]
        expect(JSON.parse(sent!)).toEqual({
            title: 'Staff Engineer',
            companyName: null,
            startMonth: null,
            endMonth: '2022-06',
            current: false,
            description: null,
            tags: ['Go', 'Rust'],
            entries: [],
        })
    })

    it('copes with a missing or non-object draft', async () => {
        const run = await begin(ID, { ...OPTIONS, draft: undefined as never })
        const sent = /<draft>\n([\s\S]*?)\n<\/draft>/.exec(run.cli.sent[0]!)?.[1]
        expect(JSON.parse(sent!)).toEqual({
            title: '',
            companyName: null,
            startMonth: null,
            endMonth: null,
            current: false,
            description: null,
            tags: [],
            entries: [],
        })
    })

    it('sends the working copy it starts from, before the opening reply', async () => {
        const run = await begin()
        expect(run.startEvents).toEqual([
            { type: 'workingCopy', workingCopy: START_COPY, changed: [], sessionId: ID },
        ])
    })

    it('refuses an id that is not a uuid, before doing anything', async () => {
        for (const id of ['', 'not-a-uuid', ID + 'x', `../${ID}`, 42, null, undefined]) {
            await expect(StartInterview(id as never, OPTIONS, () => {})).rejects.toMatchObject({
                name: 'AppError',
                message: 'Invalid interview id.',
            })
        }
        expect(ai.sessions).toHaveLength(0)
    })

    it('accepts an upper-case uuid', async () => {
        const run = await begin(ID.toUpperCase())
        expect(run.events).toEqual([])
        expect(run.cli.sent).toHaveLength(1)
    })

    it('refuses an unknown model or thinking level', async () => {
        await expect(StartInterview(ID, { ...OPTIONS, model: 'gpt-4' }, () => {})).rejects.toThrow(
            'Unknown model.',
        )
        await expect(
            StartInterview(ID, { ...OPTIONS, effort: 'extreme' as never }, () => {}),
        ).rejects.toThrow('Unknown thinking level.')
        await expect(StartInterview(ID, undefined as never, () => {})).rejects.toThrow(
            'Unknown thinking level.',
        )
        expect(ai.sessions).toHaveLength(0)
    })

    it('refuses with AI features off, and frees the id', async () => {
        await setUser({ aiFeaturesEnabled: false })
        await expect(StartInterview(ID, OPTIONS, () => {})).rejects.toThrow(
            'AI features are turned off.',
        )
        expect(ai.sessions).toHaveLength(0)

        await setUser({ aiFeaturesEnabled: true })
        await expect(begin()).resolves.toBeDefined()
    })

    it("refuses another provider's model", async () => {
        await expect(
            StartInterview(ID, { ...OPTIONS, model: 'claude-sonnet-5-5' }, () => {}),
        ).rejects.toThrow('Unknown model.')
        expect(ai.sessions).toHaveLength(0)
    })

    it('passes on the error when the provider is not installed, and frees the id', async () => {
        ai.installed = false
        await expect(StartInterview(ID, OPTIONS, () => {})).rejects.toMatchObject({
            name: 'AppError',
            message: FAKE_NOT_INSTALLED,
        })
        expect(ai.sessions).toHaveLength(0)
        ai.installed = true
        await expect(begin()).resolves.toBeDefined()
    })

    it('refuses to start a second interview under an id that is already running', async () => {
        const first = await begin()
        await expect(StartInterview(ID, OPTIONS, () => {})).rejects.toThrow('Invalid interview id.')
        expect(ai.sessions).toHaveLength(1)
        expect(first.cli.stopped).toBe(false)
    })

    it('lets an id be used again once its interview has ended', async () => {
        await begin()
        await StopInterview(ID)
        const again = await begin()
        expect(again.cli.sent).toHaveLength(1)
    })

    it('runs interviews with different ids side by side, each tagged with its own id', async () => {
        const a = await begin(ID)
        const b = await begin(OTHER_ID)
        a.reply('from a')
        b.reply('from b')
        expect(a.events.map((e) => e.sessionId)).toEqual([ID, ID])
        expect(b.events.map((e) => e.sessionId)).toEqual([OTHER_ID, OTHER_ID])
    })
})

describe('events sent to the renderer', () => {
    it('are the streamed text, then the end of the turn, in that order', async () => {
        const run = await begin()
        run.cli.canary()
        run.cli.handlers.onTextDelta('Hello ')
        run.cli.handlers.onTextDelta('there.')
        run.cli.handlers.onAssistantText('Hello there.')
        run.cli.handlers.onTurnEnd({ isError: false, message: 'Hello there.', usage: null })
        expect(run.events).toEqual([
            { type: 'text', text: 'Hello ', sessionId: ID },
            { type: 'text', text: 'there.', sessionId: ID },
            { type: 'turnEnd', sessionId: ID },
        ])
    })

    it('fall back to the finished message when the provider did not stream', async () => {
        const run = await begin()
        run.cli.canary()
        run.cli.handlers.onAssistantText('Whole message.')
        run.cli.handlers.onTurnEnd({ isError: false, message: null, usage: null })
        expect(run.events).toEqual([
            { type: 'text', text: 'Whole message.', sessionId: ID },
            { type: 'turnEnd', sessionId: ID },
        ])
    })

    it('do not repeat streamed text from the finished message on the turn after an unstreamed one', async () => {
        const run = await begin()
        run.cli.canary()
        run.cli.handlers.onAssistantText('Unstreamed.')
        run.cli.handlers.onTurnEnd({ isError: false, message: null, usage: null })
        await send(ID, 'my answer')
        run.reply('Streamed.')
        expect(run.events.filter((e) => e.type === 'text')).toEqual([
            { type: 'text', text: 'Unstreamed.', sessionId: ID },
            { type: 'text', text: 'Streamed.', sessionId: ID },
        ])
    })

    it('never show an update block, even when its tag is split across deltas', async () => {
        const run = await begin()
        const reply = `Here you go.\n${GOOD_BLOCK}`
        run.cli.canary()
        for (const piece of [reply.slice(0, 18), reply.slice(18, 40), reply.slice(40)]) {
            run.cli.handlers.onTextDelta(piece)
        }
        run.cli.handlers.onAssistantText(reply)
        run.cli.handlers.onTurnEnd({ isError: false, message: reply, usage: null })

        const shown = run.events
            .filter((e) => e.type === 'text')
            .map((e) => (e as { text: string }).text)
            .join('')
        expect(shown).toBe('Here you go.\n')
    })

    it('end with ended, after an error if the session died', async () => {
        const run = await idle()
        run.crash('The Claude CLI exited unexpectedly (code 1): kaput')
        expect(run.events.slice(-2)).toEqual([
            {
                type: 'error',
                message:
                    '[fake] The Claude CLI exited unexpectedly (code 1): kaput ' +
                    '(end this interview and start over)',
                sessionId: ID,
            },
            { type: 'ended', sessionId: ID },
        ])
    })

    it('are just ended when the interview was stopped', async () => {
        const run = await idle()
        await StopInterview(ID)
        expect(run.events.slice(-1)).toEqual([{ type: 'ended', sessionId: ID }])
        expect(run.types()).not.toContain('error')
    })

    it('play out in order over a whole interview', async () => {
        const run = await begin()
        run.reply('Question one?')
        await send(ID, 'answer one')
        run.reply(`Thanks.\n${GOOD_BLOCK}`)
        await StopInterview(ID)
        expect(run.types()).toEqual(['text', 'turnEnd', 'text', 'workingCopy', 'turnEnd', 'ended'])
    })

    it('says when a hidden block starts, after the text before it', async () => {
        const run = await answered()
        const chunks = [
            'Next?\n<work_experience_upd',
            'ate>[{"op":"set",',
            '"fields":{"title":"T"}}]',
            '</work_experience_update>',
        ]
        const delta = (i: number) => run.cli.handlers.onTextDelta(chunks[i]!)
        run.cli.canary()
        delta(0)
        expect(run.types()).toEqual(['text'])
        delta(1)
        delta(2)
        expect(run.types()).toEqual(['text', 'updating'])
        delta(3)
        expect(run.types()).toEqual(['text', 'updating', 'workingCopy'])
        run.cli.handlers.onAssistantText(chunks.join(''))
        run.cli.endTurn()
        expect(run.types()).toEqual(['text', 'updating', 'workingCopy', 'turnEnd'])
    })

    it('says it again for each block, once text or a change came between', async () => {
        const run = await answered()
        run.cli.canary()
        run.cli.handlers.onTextDelta('<work_experience_update>[')
        run.cli.handlers.onTextDelta(`${GOOD_BLOCK.slice(GOOD_BLOCK.indexOf('[') + 1)}Next?`)
        run.cli.handlers.onTextDelta('<work_experience_update>[')
        expect(run.types()).toEqual(['updating', 'text', 'workingCopy', 'updating'])
    })

    it('does not say it for a turn with no block', async () => {
        const run = await begin()
        run.reply('Just a question?')
        expect(run.types()).toEqual(['text', 'turnEnd'])
    })
})

describe('token usage', () => {
    const U = (inputTokens: number, outputTokens: number) => ({ inputTokens, outputTokens })

    it("sends the running total as it comes in, and the reply's own at its end", async () => {
        const run = await idle()
        await send(ID, 'my answer')
        run.events.splice(0)
        run.cli.handlers.onTurnUsage?.(U(100, 5))
        run.cli.reply('Next?', { end: { usage: U(120, 10) } })
        expect(run.events).toEqual([
            { type: 'usage', usage: U(100, 5), sessionId: ID },
            { type: 'text', text: 'Next?', sessionId: ID },
            { type: 'usage', usage: U(120, 10), sessionId: ID },
            { type: 'turnEnd', usage: U(120, 10), sessionId: ID },
        ])
    })

    it('counts the fix-up turns in the same reply', async () => {
        const run = await answered()
        run.cli.reply('<work_experience_update>[{"op":"nope"}]</work_experience_update>', {
            end: { usage: U(100, 10) },
        })
        expect(run.types()).not.toContain('turnEnd')
        run.cli.reply(GOOD_BLOCK, { end: { usage: U(50, 5) } })
        expect(run.events.at(-1)).toEqual({ type: 'turnEnd', usage: U(150, 15), sessionId: ID })
    })

    it("keeps each reply's tokens and the total with the transcript, across resumes", async () => {
        const run = await begin()
        run.cli.reply('First?', { end: { usage: U(100, 10) } })
        await StopInterview(ID)
        await transcriptsSettled()
        const saved = await GetOpenInterview({ kind: 'job', id: null })
        expect(saved?.messages.at(-1)).toEqual({
            role: 'assistant',
            text: 'First?',
            usage: U(100, 10),
        })
        expect(saved?.usage).toEqual(U(100, 10))

        const resumed = await begin(OTHER_ID, {
            ...OPTIONS,
            transcriptId: ID,
            resume: { message: 'back' },
        })
        resumed.cli.reply('Second?', { end: { usage: U(300, 20) } })
        expect(resumed.events.filter((e) => e.type === 'usage').at(-1)).toMatchObject({
            usage: U(400, 30),
        })
        expect(resumed.events.at(-1)).toMatchObject({ type: 'turnEnd', usage: U(300, 20) })
    })

    it('sends no counts when the provider reports none', async () => {
        const run = await idle()
        expect(run.types()).toEqual(['text', 'turnEnd'])
        expect(run.events.at(-1)).toEqual({ type: 'turnEnd', sessionId: ID })
    })
})

describe('interviewing a saved job', () => {
    async function savedJob() {
        const company = await makeCompany({ name: 'Acme' })
        const experience = await makeWorkExperience({
            title: 'Engineer',
            companyId: company.id,
            startMonth: '2021-03',
            endMonth: null,
        })
        await tagRow({ workExperienceId: experience.id }, 'Go')
        const billing = await makeJournalEntry({
            workExperienceId: experience.id,
            title: 'Billing',
            keyMetrics: '[{"value":"40%","label":"faster"}]',
        })
        const hiring = await makeJournalEntry({
            workExperienceId: experience.id,
            type: 'accomplishment',
            title: 'Hiring',
        })
        return { experience, billing, hiring }
    }

    const review = (experienceId: string): InterviewStartOptions => ({
        model: 'fake-large',
        effort: 'low',
        target: { kind: 'job', id: experienceId },
    })

    it('opens with the saved job read from the journal, its entries under refs', async () => {
        const { experience } = await savedJob()
        const run = await begin(ID, review(experience.id))
        const [opening] = run.cli.sent
        expect(opening).toContain('already saved in their journal')
        const job: unknown = JSON.parse(/<draft>\n([\s\S]*?)\n<\/draft>/.exec(opening!)![1]!)
        expect(job).toEqual({
            title: 'Engineer',
            companyName: 'Acme',
            startMonth: '2021-03',
            endMonth: null,
            current: true,
            description: null,
            tags: ['Go'],
            entries: [
                {
                    ref: 'entry-1',
                    type: 'project',
                    title: 'Billing',
                    startMonth: null,
                    endMonth: null,
                    description: null,
                    keyMetrics: [{ value: '40%', label: 'faster' }],
                    tags: [],
                },
                expect.objectContaining({ ref: 'entry-2', title: 'Hiring' }),
            ],
        })
        expect(opening).not.toContain(experience.id)
    })

    it('adds the review instructions to the system prompt, ahead of the update format', async () => {
        const { experience } = await savedJob()
        const run = await begin(ID, review(experience.id))
        expect(run.cli.options.systemPrompt).toBe(
            [
                await prompt('system.md'),
                await prompt('review.md'),
                await shared('writing-rules.md'),
                await shared('tagged-input.md'),
                await prompt('update-format.md'),
                await shared('canary.md'),
            ].join('\n\n'),
        )
    })

    it('starts the working copy from the saved job, its entries keeping their ids', async () => {
        const { experience, billing, hiring } = await savedJob()
        const run = await begin(ID, review(experience.id))
        const [event] = run.startEvents
        expect(event?.type === 'workingCopy' && event.workingCopy.entries).toEqual([
            expect.objectContaining({ ref: 'entry-1', id: billing.id, title: 'Billing' }),
            expect.objectContaining({ ref: 'entry-2', id: hiring.id, title: 'Hiring' }),
        ])
    })

    it('applies changes to saved entries by ref, keeping their ids', async () => {
        const { experience, billing, hiring } = await savedJob()
        const run = await answered(ID, review(experience.id))
        run.reply(
            block([
                { op: 'update', ref: 'entry-1', fields: { title: 'Billing, merged' } },
                { op: 'add', ref: 'new-1', fields: { title: 'On-call' } },
                { op: 'remove', ref: 'entry-2', reason: 'Merged' },
            ]),
        )
        const event = run.events.find((e) => e.type === 'workingCopy')
        expect(event?.type === 'workingCopy' && event).toMatchObject({
            changed: ['entry-1', 'new-1', 'entry-2'],
            workingCopy: {
                entries: [
                    { ref: 'entry-1', id: billing.id, title: 'Billing, merged', updated: true },
                    { ref: 'entry-2', id: hiring.id, removal: { reason: 'Merged' } },
                    { ref: 'new-1', title: 'On-call' },
                ],
            },
        })
    })

    it.each([
        ['an unknown id', () => crypto.randomUUID()],
        [
            'a deleted job',
            async () => (await makeWorkExperience({ objectDeleted: isoDaysFromNow(-1) })).id,
        ],
        ['an id that is not a uuid', () => 'nope'],
    ])('refuses %s and starts no session', async (_, id) => {
        await expect(StartInterview(ID, review(await id()), () => {})).rejects.toThrow(
            'This job is no longer in your journal.',
        )
        expect(ai.sessions).toHaveLength(0)
        await expect(begin()).resolves.toBeDefined()
    })

    it('refuses a non-string id as invalid and starts no session', async () => {
        await expect(StartInterview(ID, review(42 as never), () => {})).rejects.toThrow(
            'Invalid interview id.',
        )
        expect(ai.sessions).toHaveLength(0)
    })
})

describe('update blocks', () => {
    it('are hidden and not applied in the opening reply, which the model hears about next', async () => {
        const run = await begin()
        run.reply(`Hi! First question?\n${GOOD_BLOCK}`)
        expect(run.types()).toEqual(['text', 'turnEnd'])
        expect(run.cli.sent).toHaveLength(1)
        expect(
            (await transcriptsSettled(), await GetOpenInterview({ kind: 'job', id: null }))
                ?.workingCopy,
        ).toEqual({
            subject: OPTIONS.draft,
            entries: [],
        })

        await send(ID, 'my answer')
        expect(run.cli.sent[1]).toMatch(
            /^The changes to the draft in your first message were not applied/,
        )
        expect(run.cli.sent[1]!.endsWith('my answer')).toBe(true)
        run.reply('ok')
        await send(ID, 'more')
        expect(run.cli.sent[2]).toBe('more')
    })

    it('are not mentioned to the model when the opening made none', async () => {
        const run = await idle()
        await send(ID, 'my answer')
        expect(run.cli.sent[1]).toBe('my answer')
    })

    it('are applied in the first reply of a resumed interview', async () => {
        await idle()
        await StopInterview(ID)
        await transcriptsSettled()
        const resumed = await begin(OTHER_ID, {
            ...OPTIONS,
            transcriptId: ID,
            resume: { message: 'back' },
        })
        resumed.reply(GOOD_BLOCK)
        expect(resumed.types()).toEqual(['workingCopy', 'turnEnd'])
    })

    it('are applied and sent as the working copy before the turn ends', async () => {
        const run = await answered()
        run.reply(`Next question?\n${GOOD_BLOCK}`)
        expect(run.events.slice(1)).toEqual([
            {
                type: 'workingCopy',
                sessionId: ID,
                changed: ['subject'],
                workingCopy: {
                    subject: { ...OPTIONS.draft, title: 'Staff Engineer' },
                    entries: [],
                },
            },
            { type: 'turnEnd', sessionId: ID },
        ])
        expect(run.cli.sent).toHaveLength(0)
    })

    it('are applied as each one closes, so the draft changes while the reply streams', async () => {
        const run = await answered()
        run.cli.canary()
        run.cli.handlers.onTextDelta(block([{ op: 'set', fields: { title: 'A' } }]))
        expect(run.types()).toEqual(['workingCopy'])
        run.cli.handlers.onTextDelta(block([{ op: 'set', fields: { companyName: 'B' } }]))
        expect(run.types()).toEqual(['workingCopy', 'workingCopy'])
        run.cli.endTurn()
        const last = run.events.filter((e) => e.type === 'workingCopy').at(-1)
        expect(last?.type === 'workingCopy' && last.workingCopy.subject).toMatchObject({
            title: 'A',
            companyName: 'B',
        })
    })

    it('build on the working copy across turns', async () => {
        const run = await answered()
        run.reply(block([{ op: 'add', ref: 'new-1', fields: { title: 'Billing' } }]))
        await send(ID, 'more')
        run.reply(block([{ op: 'update', ref: 'new-1', fields: { tags: ['Go'] } }]))
        const saved = await (async () => (
            await transcriptsSettled(),
            GetOpenInterview({ kind: 'job', id: null })
        ))()
        expect(saved?.workingCopy?.entries).toEqual([
            expect.objectContaining({ ref: 'new-1', title: 'Billing', tags: ['Go'] }),
        ])
    })

    it('send failed changes back to the model, without a turn end in between, keeping the good ones', async () => {
        const run = await answered()
        run.reply(
            block([
                { op: 'set', fields: { companyName: 'Initech' } },
                { op: 'update', ref: 'nope', fields: { title: 'x' } },
            ]),
        )
        // Still the same reply to the user, so it reads as updating until the fix arrives.
        expect(run.types()).toEqual(['workingCopy', 'updating'])
        expect(run.cli.sent).toHaveLength(1)
        expect(run.cli.sent[0]).toContain('Change 2 (update): There is no entry "nope".')
        expect(run.cli.sent[0]).toContain('<work_experience_update>')

        run.reply(GOOD_BLOCK)
        expect(run.types()).toEqual(['workingCopy', 'updating', 'workingCopy', 'turnEnd'])
    })

    it('are retried when the closing tag is missing', async () => {
        const run = await answered()
        run.reply(UNCLOSED_BLOCK)
        expect(run.cli.sent[0]).toContain('no closing </work_experience_update> tag')
    })

    it('get two fix-up attempts, then the user is told what could not be applied', async () => {
        const run = await answered()
        run.reply(BAD_BLOCK)
        run.reply(BAD_BLOCK)
        expect(run.types()).toEqual(['updating'])
        run.reply(BAD_BLOCK)

        expect(run.cli.sent).toHaveLength(2)
        expect(run.events).toEqual([
            { type: 'updating', sessionId: ID },
            {
                type: 'error',
                message:
                    'Some changes to the draft could not be applied. Change 1 (set): "title" can\'t be empty.',
                sessionId: ID,
            },
            { type: 'turnEnd', sessionId: ID },
        ])
    })

    it('can still succeed on the last fix-up attempt', async () => {
        const run = await answered()
        run.reply(BAD_BLOCK)
        run.reply(UNCLOSED_BLOCK)
        run.reply(GOOD_BLOCK)
        expect(run.types()).toEqual(['updating', 'workingCopy', 'turnEnd'])
        expect(run.cli.sent).toHaveLength(2)
    })

    it('start with two fresh fix-up attempts on the next turn after giving up', async () => {
        const run = await answered()
        for (let i = 0; i < 3; i++) run.reply(BAD_BLOCK)
        await send(ID, 'try again')

        run.reply(BAD_BLOCK)
        run.reply(BAD_BLOCK)
        run.reply(GOOD_BLOCK)
        expect(run.types().filter((t) => t === 'workingCopy')).toHaveLength(1)
    })

    it('keep the user from sending while a fix-up is in flight', async () => {
        const run = await answered()
        run.reply(BAD_BLOCK)
        await expect(send(ID, 'hello?')).rejects.toThrow(
            'Wait for the reply before sending another message.',
        )
    })
})

describe("the user's edits", () => {
    const FIELDS = { ...OPTIONS.draft, title: 'Lead Engineer' }
    const ENTRY = {
        type: 'project',
        title: 'Billing v2',
        startMonth: null,
        endMonth: null,
        description: null,
        keyMetrics: [],
        tags: [],
    }

    it('change the working copy, add a note, and go to the model with the next message', async () => {
        const run = await idle()
        const out = await EditInterview(ID, { op: 'set', fields: FIELDS })
        expect(out).toEqual({
            workingCopy: { subject: FIELDS, entries: [] },
            note: 'You edited the job',
        })
        await send(ID, 'It was payments')
        const sent = run.cli.sent.at(-1)!
        expect(sent).toContain(await prompt('user-edits.md').then((p) => p.split('\n')[0]!))
        expect(sent).toContain('"title": "Lead Engineer"')
        expect(sent.endsWith('It was payments')).toBe(true)
        expect(sent).not.toMatch(/\{\{/)
    })

    it('go to the model only once', async () => {
        const run = await idle()
        await EditInterview(ID, { op: 'set', fields: FIELDS })
        await send(ID, 'one')
        run.reply('ok')
        await send(ID, 'two')
        expect(run.cli.sent.at(-1)).toBe('two')
    })

    it('are listed by what they touched, as it is when the message goes', async () => {
        const run = await idle()
        await EditInterview(ID, { op: 'set', fields: FIELDS })
        await EditInterview(ID, { op: 'set', fields: { ...FIELDS, title: 'Principal' } })
        await send(ID, 'next')
        const sent = run.cli.sent.at(-1)!
        expect(sent).toContain('"title": "Principal"')
        expect(sent).not.toContain('Lead Engineer')
    })

    it('name the entry in the note, and keep the transcript', async () => {
        const run = await idle()
        await send(ID, 'go')
        run.reply(block([{ op: 'add', ref: 'new-1', fields: { title: 'Billing' } }]))
        const edited = await EditInterview(ID, { op: 'update', ref: 'new-1', fields: ENTRY })
        expect(edited.note).toBe('You edited \u201cBilling v2\u201d')
        const removed = await EditInterview(ID, { op: 'remove', ref: 'new-1' })
        expect(removed.note).toBe('You removed \u201cBilling v2\u201d')
        expect(removed.workingCopy.entries).toEqual([])
        await transcriptsSettled()
        expect((await GetOpenInterview({ kind: 'job', id: null }))?.messages.slice(-2)).toEqual([
            { role: 'note', text: 'You edited \u201cBilling v2\u201d' },
            { role: 'note', text: 'You removed \u201cBilling v2\u201d' },
        ])
    })

    it('are refused while the model has the turn', async () => {
        await begin()
        await expect(EditInterview(ID, { op: 'set', fields: FIELDS })).rejects.toThrow(
            'Wait for the reply before editing the draft.',
        )
    })

    it('are refused when they do not check out, and change nothing', async () => {
        await idle()
        await expect(
            EditInterview(ID, { op: 'set', fields: { ...FIELDS, title: ' ' } }),
        ).rejects.toThrow('"title" can\'t be empty.')
        await transcriptsSettled()
        expect((await GetOpenInterview({ kind: 'job', id: null }))?.workingCopy).toEqual(START_COPY)
    })

    it('work on a paused interview, and reach the model when it resumes', async () => {
        await idle()
        await StopInterview(ID)
        await transcriptsSettled()
        await EditInterview(ID, { op: 'set', fields: FIELDS })
        expect(
            job((await GetOpenInterview({ kind: 'job', id: null }))?.workingCopy?.subject)?.title,
        ).toBe('Lead Engineer')

        const resumed = await begin(OTHER_ID, {
            ...OPTIONS,
            transcriptId: ID,
            resume: { message: 'back' },
        })
        const [opening] = resumed.cli.sent
        expect(opening).toContain('the user edited the draft')
        // The note comes first, then the opening with the draft as it is now.
        const note = /<user_edits>\n([\s\S]*?)\n<\/user_edits>/.exec(opening!)?.[1]
        const draft = /<draft>\n([\s\S]*?)\n<\/draft>/.exec(opening!)?.[1]
        expect(JSON.parse(note!)).toMatchObject({ experience: { title: 'Lead Engineer' } })
        expect(JSON.parse(draft!)).toMatchObject({ title: 'Lead Engineer' })
    })

    it('are refused on a missing or finished transcript, or a bad id', async () => {
        await expect(EditInterview(ID, { op: 'set', fields: FIELDS })).rejects.toThrow(
            'This interview can no longer be edited.',
        )
        await idle()
        await FinishInterview(ID, (await makeWorkExperience()).id)
        await expect(EditInterview(ID, { op: 'set', fields: FIELDS })).rejects.toThrow(
            'This interview can no longer be edited.',
        )
        await expect(EditInterview('nope', {})).rejects.toThrow('Invalid interview id.')
    })
})

describe('a company changed on the form (sc-651)', () => {
    const FORM = { ...OPTIONS.draft, companyName: 'Initech' }
    const companyBlock = (name: string) => block([{ op: 'set', fields: { companyName: name } }])

    it('goes into the working copy as the user edit, with a note, and to the model next', async () => {
        const run = await idle()
        const out = await SyncInterviewForm(ID, FORM)
        expect(out).toEqual({
            workingCopy: { subject: FORM, entries: [] },
            note: 'You changed the company on the form to “Initech”',
        })
        await send(ID, 'next')
        const sent = run.cli.sent.at(-1)!
        expect(sent).toContain(await prompt('user-edits.md').then((p) => p.split('\n')[0]!))
        expect(sent).toContain('"companyName": "Initech"')
        await transcriptsSettled()
        const saved = await GetOpenInterview({ kind: 'job', id: null })
        expect(job(saved?.draft)?.companyName).toBe('Initech')
        expect(saved?.messages.at(-2)).toEqual({ role: 'note', text: out!.note })
    })

    it('replaces a company the AI named before the user changed the form', async () => {
        const run = await answered()
        run.reply(companyBlock('Globex'))
        const out = await SyncInterviewForm(ID, FORM)
        expect(job(out?.workingCopy.subject)?.companyName).toBe('Initech')
    })

    it('leaves a company the AI named when the form did not change', async () => {
        const run = await answered()
        run.reply(companyBlock('Globex'))
        expect(await SyncInterviewForm(ID, OPTIONS.draft)).toBeNull()
        await transcriptsSettled()
        expect(
            job((await GetOpenInterview({ kind: 'job', id: null }))?.workingCopy?.subject)
                ?.companyName,
        ).toBe('Globex')
    })

    it('is nothing when the form already names the same company, spelled another way', async () => {
        const run = await answered()
        run.reply(companyBlock('Initech'))
        expect(await SyncInterviewForm(ID, { ...FORM, companyName: 'Initech, Inc.' })).toBeNull()
    })

    it('notes a company cleared on the form', async () => {
        await idle()
        const out = await SyncInterviewForm(ID, { ...OPTIONS.draft, companyName: null })
        expect(out?.note).toBe('You removed the company on the form')
        expect(job(out?.workingCopy.subject)?.companyName).toBeNull()
    })

    it('comes with a message too, updating the panel', async () => {
        const run = await idle()
        await SendInterviewMessage(ID, 'next', FORM)
        expect(run.events.find((e) => e.type === 'workingCopy')).toMatchObject({
            type: 'workingCopy',
            workingCopy: { subject: { companyName: 'Initech' } },
        })
        expect(run.cli.sent.at(-1)).toContain('"companyName": "Initech"')
    })

    it('comes with a resume', async () => {
        await idle()
        await StopInterview(ID)
        await transcriptsSettled()
        const resumed = await begin(OTHER_ID, {
            ...OPTIONS,
            draft: FORM,
            transcriptId: ID,
            resume: { message: 'back' },
        })
        expect(resumed.startEvents[0]).toMatchObject({
            workingCopy: { subject: { companyName: 'Initech' } },
        })
        expect(resumed.cli.sent[0]).toContain('the user edited the draft')
    })

    it('is refused while the model has the turn', async () => {
        await begin()
        await expect(SyncInterviewForm(ID, FORM)).rejects.toThrow(
            'Wait for the reply before editing the draft.',
        )
    })
})

describe('the canary (sc-231)', () => {
    it('drops a reply without it, applies none of its changes, and ends the session', async () => {
        const run = await answered()
        run.cli.reply(`Great answer! ${GOOD_BLOCK}`, { canary: false })
        expect(run.events).toEqual([
            {
                type: 'error',
                message: t('errors.ai.interview.noCanaryCarryOn'),
                sessionId: ID,
            },
            { type: 'ended', sessionId: ID },
        ])
    })

    it('says to start over when the dropped reply was the opening', async () => {
        const run = await begin()
        run.cli.reply('Hi!', { canary: false })
        expect(run.events[0]).toEqual({
            type: 'error',
            message: t('errors.ai.interview.noCanaryStartOver'),
            sessionId: ID,
        })
    })
})

describe('turn errors', () => {
    it("are worded by the provider, with the interview's way to retry", async () => {
        const run = await begin()
        run.fail('API Error: Overloaded')
        expect(run.events).toEqual([
            {
                type: 'error',
                message: '[fake] API Error: Overloaded (end this interview and start over)',
                sessionId: ID,
            },
            { type: 'turnEnd', sessionId: ID },
        ])
    })

    it('ends the turn but not the interview, and does not retry', async () => {
        const run = await begin()
        run.fail('API Error: Overloaded')
        expect(run.types()).toEqual(['error', 'turnEnd'])
        expect(run.cli.sent).toHaveLength(1)
        await expect(send(ID, 'again')).resolves.toBeUndefined()
        expect(run.cli.sent).toHaveLength(2)
    })

    it('say when signing in would fix them, for the dialog to offer it (sc-391)', async () => {
        const run = await begin()
        run.fail('Please run /login')
        expect(run.events[0]).toEqual({
            type: 'error',
            message: '[fake] Please run /login (end this interview and start over)',
            signIn: true,
            sessionId: ID,
        })
    })

    it('say so too when a login error kills the CLI (sc-391)', async () => {
        const run = await begin()
        run.cli.exit('Please run /login')
        expect(run.events).toEqual([
            {
                type: 'error',
                message: '[fake] Please run /login (end this interview and start over)',
                signIn: true,
                sessionId: ID,
            },
            { type: 'ended', sessionId: ID },
        ])
    })

    it('passes the text already streamed before the error through', async () => {
        const run = await begin()
        run.cli.canary()
        run.cli.handlers.onTextDelta('Partial ans')
        run.fail('API Error: boom')
        expect(run.types()).toEqual(['text', 'error', 'turnEnd'])
    })
})

describe('sending messages', () => {
    it('delivers the user text to the session once the previous reply is done', async () => {
        const run = await idle()
        await send(ID, 'I led a team of five.')
        expect(run.cli.sent.at(-1)).toBe('I led a team of five.')
    })

    it('refuses a second message while the model is still replying', async () => {
        const run = await begin()
        await expect(send(ID, 'too soon')).rejects.toMatchObject({
            name: 'AppError',
            message: 'Wait for the reply before sending another message.',
        })
        expect(run.cli.sent).toHaveLength(1)

        run.reply('Done')
        await send(ID, 'now')
        await expect(send(ID, 'and again')).rejects.toThrow('Wait for the reply')
        expect(run.cli.sent).toHaveLength(2)
    })

    it('refuses an empty, blank or non-text message', async () => {
        const run = await idle()
        for (const text of ['', '   \n', 7, null, undefined]) {
            await expect(send(ID, text)).rejects.toThrow('The message is empty.')
        }
        expect(run.cli.sent).toHaveLength(1)
    })

    it('refuses a message over the length limit but takes one at it', async () => {
        const run = await idle()
        await expect(send(ID, 'a'.repeat(MAX_INTERVIEW_MESSAGE_LENGTH + 1))).rejects.toThrow(
            'The message is too long.',
        )
        await send(ID, 'a'.repeat(MAX_INTERVIEW_MESSAGE_LENGTH))
        expect(run.cli.sent.at(-1)).toHaveLength(MAX_INTERVIEW_MESSAGE_LENGTH)
    })

    it('refuses an interview that never existed or has ended', async () => {
        await expect(send(ID, 'hi')).rejects.toThrow('This interview has ended.')
        const run = await idle()
        run.crash('gone')
        await expect(send(ID, 'hi')).rejects.toMatchObject({
            name: 'AppError',
            message: 'This interview has ended.',
        })
    })
})

describe('transcripts', () => {
    /** The open transcript once its queued writes have landed. */
    async function open(experienceId: string | null = null) {
        await transcriptsSettled()
        return GetOpenInterview({ kind: 'job', id: experienceId })
    }

    it('keeps what the user saw of each turn, with the form and working copy, but not the hidden block', async () => {
        const run = await idle()
        await send(ID, 'Payments team')
        run.reply(`Thanks.\n${GOOD_BLOCK}`)
        const saved = await open()
        expect(saved).toMatchObject({
            id: ID,
            draft: OPTIONS.draft,
            messages: [
                { role: 'assistant', text: 'Hi! First question?' },
                { role: 'user', text: 'Payments team' },
                { role: 'assistant', text: 'Thanks.' },
            ],
        })
        expect(job(saved?.workingCopy?.subject)?.title).toBe('Staff Engineer')
    })

    it('keeps the form as last sent', async () => {
        await idle()
        await SendInterviewMessage(ID, 'More', { ...OPTIONS.draft, title: 'Lead' })
        ai.last.reply('Ok.')
        const saved = await open()
        expect(job(saved?.draft)?.title).toBe('Lead')
    })

    it('keeps a reply cut off by the process ending', async () => {
        const run = await begin()
        run.cli.canary()
        run.cli.handlers.onTextDelta('Half a ques')
        run.crash('boom')
        expect((await open())?.messages).toEqual([{ role: 'assistant', text: 'Half a ques' }])
    })

    it('resumes in a new session with the conversation so far and the next message', async () => {
        await idle()
        await StopInterview(ID)
        await transcriptsSettled()
        const resumed = await begin(OTHER_ID, {
            ...OPTIONS,
            transcriptId: ID,
            resume: { message: ' It was payments ' },
        })
        const [opening] = resumed.cli.sent
        expect(opening).toContain('Interviewer: Hi! First question?')
        expect(resumed.startEvents).toEqual([
            { type: 'workingCopy', workingCopy: START_COPY, changed: [], sessionId: OTHER_ID },
        ])
        expect(opening).toContain('It was payments')
        expect(opening).not.toMatch(/\{\{/)
        expect(opening).not.toContain(await prompt('start.md'))
        resumed.reply('And the team size?')
        expect((await open())?.messages.map((m) => m.text)).toEqual([
            'Hi! First question?',
            'It was payments',
            'And the team size?',
        ])
    })

    it('refuses to resume a transcript that is missing, finished, running or for another job', async () => {
        const resume = { ...OPTIONS, transcriptId: ID, resume: { message: 'hi' } }
        await expect(StartInterview(OTHER_ID, resume, () => {})).rejects.toThrow(
            'This interview can no longer be continued.',
        )

        await idle()
        await expect(StartInterview(OTHER_ID, resume, () => {})).rejects.toThrow(
            'This interview can no longer be continued.',
        )
        await StopInterview(ID)
        const job = await makeWorkExperience()
        await expect(
            StartInterview(
                OTHER_ID,
                {
                    model: 'fake-large',
                    effort: 'low',
                    target: { kind: 'job', id: job.id },
                    transcriptId: ID,
                    resume: { message: 'hi' },
                },
                () => {},
            ),
        ).rejects.toThrow('This interview can no longer be continued.')

        await FinishInterview(ID, job.id)
        await expect(StartInterview(OTHER_ID, resume, () => {})).rejects.toThrow(
            'This interview can no longer be continued.',
        )
    })

    it("drops the form's open transcript when a fresh one starts", async () => {
        await idle()
        await StopInterview(ID)
        await idle(OTHER_ID)
        expect((await open())?.id).toBe(OTHER_ID)
        expect(await readTranscript(ID)).toBeNull()
    })

    it("keeps a job's answered interview as history for the next one", async () => {
        const job = await makeWorkExperience()
        const review = {
            model: 'fake-large',
            effort: 'low',
            target: { kind: 'job', id: job.id },
        } as const
        const first = await begin(ID, review)
        first.reply('First question?')
        await send(ID, 'We shipped billing')
        first.reply('Noted.')
        await StopInterview(ID)

        const second = await begin(OTHER_ID, review)
        expect(second.cli.sent[0]).toContain('User: We shipped billing')
        expect((await readTranscript(ID))?.state).toBe('done')
        second.reply('Welcome back.')
        expect((await open(job.id))?.id).toBe(OTHER_ID)
    })

    it('keeps the saved job it started from, through a resume after the job moved (sc-742)', async () => {
        const row = await makeWorkExperience({ title: 'Engineer' })
        const review = {
            model: 'fake-large',
            effort: 'low',
            target: { kind: 'job', id: row.id },
        } as const
        const first = await begin(ID, review)
        first.reply('First question?')
        await send(ID, 'Call it lead')
        first.reply(GOOD_BLOCK)
        await StopInterview(ID)
        await UpdateWorkExperience({ ...row, tags: [], title: 'Moved' })

        await begin(OTHER_ID, { ...review, transcriptId: ID, resume: { message: 'Go on' } })
        const saved = await open(row.id)
        expect(job(saved?.startCopy?.subject)?.title).toBe('Engineer')
        expect(job(saved?.workingCopy?.subject)?.title).toBe('Staff Engineer')
    })

    it('opens a transcript from before the start copy was kept (sc-742)', async () => {
        await idle()
        await transcriptsSettled()
        const { startCopy: _startCopy, ...old } = (await readTranscript(ID))!
        await writeTranscript(old as InterviewTranscript)
        expect(await open()).toMatchObject({ id: ID, startCopy: null })
    })

    it('says there are no earlier interviews on a job with none', async () => {
        const job = await makeWorkExperience()
        const run = await begin(ID, {
            model: 'fake-large',
            effort: 'low',
            target: { kind: 'job', id: job.id },
        })
        expect(run.cli.sent[0]).toContain('<earlier_interviews>\nNone.\n</earlier_interviews>')
    })

    it('finishes onto the saved job, and a late turn from the closed session changes nothing', async () => {
        const run = await idle()
        await send(ID, 'answer')
        const job = await makeWorkExperience()
        await FinishInterview(ID, job.id)
        expect(run.cli.stopped).toBe(true)
        run.reply('late')
        await transcriptsSettled()
        expect(await readTranscript(ID)).toMatchObject({
            state: 'done',
            target: { kind: 'job', id: job.id },
        })
        expect((await readTranscript(ID))?.messages.map((m) => m.text)).not.toContain('late')
        expect(await open()).toBeNull()
    })

    it('deletes on discard and stops the session', async () => {
        const run = await idle()
        await DeleteInterview(ID)
        expect(run.cli.stopped).toBe(true)
        expect(await open()).toBeNull()
        expect(await readTranscript(ID)).toBeNull()
    })

    it('refuses bad ids when finishing', async () => {
        await expect(FinishInterview('nope', crypto.randomUUID())).rejects.toThrow(
            'Invalid interview id.',
        )
        await expect(FinishInterview(ID, 42)).rejects.toThrow('Invalid interview id.')
        expect(await GetOpenInterview('not-an-id')).toBeNull()
    })

    it('purges transcripts idle 30 days, but not recent or running ones', async () => {
        const job = await makeWorkExperience()
        const review = {
            model: 'fake-large',
            effort: 'low',
            target: { kind: 'job', id: job.id },
        } as const
        useFakeClock(Date.now() - 31 * 24 * 60 * 60 * 1000)
        ;(await begin(ID, review)).reply('Old question?')
        await StopInterview(ID)
        await idle(OTHER_ID)
        await transcriptsSettled()
        useRealClock()
        const recent = crypto.randomUUID()
        ;(
            await begin(recent, {
                ...review,
                target: { kind: 'job', id: (await makeWorkExperience()).id },
            })
        ).reply('Hi')

        expect(await PurgeInterviews()).toBe(1)
        expect(await readTranscript(ID)).toBeNull()
        expect(await readTranscript(OTHER_ID)).not.toBeNull()
        await StopInterview(OTHER_ID)
        expect(await PurgeInterviews()).toBe(1)
        expect(await readTranscript(OTHER_ID)).toBeNull()
        expect(await readTranscript(recent)).not.toBeNull()
    })
})

describe('stopping', () => {
    it('ends one interview and leaves the others running', async () => {
        const a = await begin(ID)
        const b = await begin(OTHER_ID)
        await StopInterview(ID)
        expect(a.cli.stopped).toBe(true)
        expect(b.cli.stopped).toBe(false)
        b.reply('still here')
        expect(b.types()).toEqual(['text', 'turnEnd'])
    })

    it('is harmless for an unknown or already-stopped interview', async () => {
        await expect(StopInterview(ID)).resolves.toBeUndefined()
        const run = await begin()
        await StopInterview(ID)
        await StopInterview(ID)
        expect(run.types().filter((t) => t === 'ended')).toHaveLength(1)
    })

    it('quitting ends every running interview', async () => {
        const a = await begin(ID)
        const b = await begin(OTHER_ID)
        shutdownAi()
        expect(a.types()).toEqual(['ended'])
        expect(b.types()).toEqual(['ended'])
    })
})

describe('the dev trace', () => {
    afterEach(() => setAiTraceSink(null))

    it("names the user's answer in their turn and nothing in the opening or a fix-up", async () => {
        const events: AiTraceEvent[] = []
        setAiTraceSink((event) => events.push(shown(event)))
        const run = await begin()
        run.reply('Hi! First question?')
        await send(ID, '  my answer ')
        run.reply(BAD_BLOCK)

        const turns = tracedTurns(events)
        expect(turns.map((t) => t.text)).toEqual(run.cli.sent)
        expect(turns.map((t) => t.user)).toEqual([undefined, '  my answer ', undefined])
    })

    it("marks the user's message inside the prompt that resumes an interview", async () => {
        await idle()
        await StopInterview(ID)
        await transcriptsSettled()
        const events: AiTraceEvent[] = []
        setAiTraceSink((event) => events.push(shown(event)))
        const resumed = await begin(OTHER_ID, {
            ...OPTIONS,
            transcriptId: ID,
            resume: { message: ' It was payments ' },
        })
        const [turn] = tracedTurns(events)
        expect(turn!.text).toBe(resumed.cli.sent[0])
        expect(turn!.user).toBe(' It was payments ')
    })

    it('marks the update block as hidden', async () => {
        const events: AiTraceEvent[] = []
        setAiTraceSink((event) => events.push(shown(event)))
        const run = await begin()
        run.reply(`Hi! ${GOOD_BLOCK} First question?`)
        expect(tracedReplies(events)[0]).toEqual([
            { kind: 'hidden', text: `${CANARY}\n` },
            { kind: 'shown', text: 'Hi! ' },
            { kind: 'hidden', text: GOOD_BLOCK },
            { kind: 'shown', text: ' First question?' },
        ])
    })
})

describe('usage (sc-750)', () => {
    /** An idle interview the user has answered `count` times. */
    async function withAnswers(count: number) {
        const run = await idle()
        for (let i = 0; i < count; i++) {
            await send(ID, `answer ${i}`)
            run.reply('Next question?')
        }
        await transcriptsSettled()
        return run
    }

    it('counts a saved interview by its kind', async () => {
        const usage = recordUsage()
        await withAnswers(1)
        await FinishInterview(ID, (await makeWorkExperience()).id)
        expect(usage.named('interview ended')).toEqual([
            { kind: 'job', outcome: 'saved', answers: '1-3', origin: 'app' },
        ])
    })

    it.each([
        [0, '0'],
        [3, '1-3'],
        [4, '4-10'],
        [11, '11+'],
    ])('counts a discarded interview with %i answers as %s', async (count, answers) => {
        const usage = recordUsage()
        await withAnswers(count)
        await DeleteInterview(ID)
        expect(usage.named('interview ended')).toEqual([
            { kind: 'job', outcome: 'discarded', answers, origin: 'app' },
        ])
    })

    it('counts nothing for an interview that was never there', async () => {
        const usage = recordUsage()
        await DeleteInterview(ID)
        expect(usage.named('interview ended')).toEqual([])
    })
})
