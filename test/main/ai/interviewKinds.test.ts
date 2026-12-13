// The interviews that aren't a job's: outside work, a section with no form that always
// starts from every highlight outside a job, and education and awards, one item's fields
// with no entries. The engine is the job's (interview.test.ts); these guard what each kind
// brings: what it starts from, what its blocks may change, its history and its finish.
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { initPrompts } from '../../../src/main/ai/prompts'
import {
    EditInterview,
    FinishInterview,
    GetOpenInterview,
    SendInterviewMessage,
    StartInterview,
    StopInterview,
} from '../../../src/main/ai/interview'
import { shutdownAi } from '../../../src/main/ai/aiTask'
import {
    initTranscripts,
    readTranscript,
    transcriptsSettled,
} from '../../../src/main/ai/interviewTranscripts'
import type {
    InterviewEvent,
    InterviewStartOptions,
    InterviewWorkingCopy,
} from '../../../src/shared/ai'
import { setupTestDb } from '../helpers/db'
import {
    isoDaysFromNow,
    makeAward,
    makeEducation,
    makeJournalEntry,
    makeUser,
    makeWorkExperience,
} from '../helpers/factories'
import { shown, useFakeProvider } from './fakeProvider'

setupTestDb()
const ai = useFakeProvider()

const ID = '3f0c7a52-9d1e-4b1a-8c55-0a1b2c3d4e5f'
const OTHER_ID = '9b2e6d10-4c3a-4f7e-9a8b-1c2d3e4f5a6b'

const base = { model: 'fake-large', effort: 'low' } as const
const OUTSIDE_WORK = { ...base, target: { kind: 'outsideWork', id: null } } as const

beforeEach(async () => {
    initPrompts(fileURLToPath(new URL('../../../prompts', import.meta.url)))
    await makeUser({ aiFeaturesEnabled: true })
})

afterEach(() => {
    shutdownAi()
})

async function begin(options: InterviewStartOptions, id = ID) {
    const events: InterviewEvent[] = []
    await StartInterview(id, options, (event) => events.push(shown(event)))
    const cli = ai.last
    const copies = () => events.flatMap((e) => (e.type === 'workingCopy' ? [e.workingCopy] : []))
    return { events, cli, copies, latest: () => copies().at(-1) }
}

/** Opened and answered once, so the next reply may change the draft. */
async function answered(options: InterviewStartOptions, id = ID) {
    const run = await begin(options, id)
    run.cli.reply('Hi! First question?')
    await SendInterviewMessage(id, 'my answer')
    return run
}

const draftIn = (opening: string | undefined): unknown =>
    JSON.parse(/<draft>\n([\s\S]*?)\n<\/draft>/.exec(opening!)![1]!)
const backgroundIn = (opening: string | undefined) =>
    JSON.parse(/<background>\n([\s\S]*?)\n<\/background>/.exec(opening!)![1]!) as {
        education: Record<string, unknown>[]
        awards: Record<string, unknown>[]
        otherHighlights: unknown[]
    }

describe('the outside-work interview', () => {
    it('starts from every highlight outside a job, under refs, and none of a job’s', async () => {
        const reader = await makeJournalEntry({ title: 'Feed reader' })
        await makeJournalEntry({ title: 'Mentoring', type: 'shoutout' })
        const job = await makeWorkExperience()
        await makeJournalEntry({ title: 'Job work', workExperienceId: job.id })
        const run = await begin(OUTSIDE_WORK)

        expect(run.copies()[0]).toEqual({
            subject: null,
            entries: [
                expect.objectContaining({ ref: 'entry-1', id: reader.id, title: 'Feed reader' }),
                expect.objectContaining({ ref: 'entry-2', title: 'Mentoring' }),
            ],
        })
        const opening = run.cli.sent[0]
        expect(draftIn(opening)).toMatchObject({
            entries: [{ ref: 'entry-1', title: 'Feed reader' }, { ref: 'entry-2' }],
        })
        expect(opening).not.toContain(reader.id)
        // They are the draft, so the background doesn't list them again.
        expect(backgroundIn(opening).otherHighlights).toEqual([])
    })

    it('runs as its own task, with its own prompts', async () => {
        const run = await begin(OUTSIDE_WORK)
        expect(run.cli.options.feature).toBe('outside-work-interview')
        expect(run.cli.options.systemPrompt).toContain('<outside_work_update>')
    })

    it('refuses a target with an id', async () => {
        await expect(
            StartInterview(
                ID,
                { ...base, target: { kind: 'outsideWork', id: crypto.randomUUID() } },
                () => {},
            ),
        ).rejects.toThrow('Invalid interview id.')
        expect(ai.sessions).toHaveLength(0)
    })

    it('adds, updates and removes entries, and refuses to set fields it has none of', async () => {
        await makeJournalEntry({ title: 'Feed reader' })
        const run = await answered(OUTSIDE_WORK)
        run.cli.reply(
            '<outside_work_update>' +
                JSON.stringify([
                    { op: 'update', ref: 'entry-1', fields: { tags: ['Rust'] } },
                    { op: 'add', ref: 'new-1', fields: { title: 'Chess engine' } },
                    { op: 'set', fields: { title: 'x' } },
                ]) +
                '</outside_work_update>',
        )
        expect(run.latest()?.entries).toEqual([
            expect.objectContaining({ ref: 'entry-1', tags: ['Rust'], updated: true }),
            expect.objectContaining({ ref: 'new-1', title: 'Chess engine' }),
        ])
        expect(run.latest()?.subject).toBeNull()
        // The bad change goes back to the model, not to the draft.
        expect(run.cli.sent.at(-1)).toContain('there is nothing to set')
    })

    it('keeps an answered interview as history for the next one', async () => {
        const first = await begin(OUTSIDE_WORK)
        first.cli.reply('First question?')
        await SendInterviewMessage(ID, 'I run a meetup')
        first.cli.reply('Noted.')
        await StopInterview(ID)

        const second = await begin(OUTSIDE_WORK, OTHER_ID)
        expect(second.cli.sent[0]).toContain('User: I run a meetup')
        expect((await readTranscript(ID))?.state).toBe('done')
    })

    it('finishes with no item id, as history for the section', async () => {
        await answered(OUTSIDE_WORK)
        await FinishInterview(ID, null)
        await transcriptsSettled()
        expect(await readTranscript(ID)).toMatchObject({
            state: 'done',
            target: { kind: 'outsideWork', id: null },
        })
        expect(await GetOpenInterview({ kind: 'outsideWork', id: null })).toBeNull()
    })

    it('refuses an item id on finish, and an item kind refuses none', async () => {
        await answered(OUTSIDE_WORK)
        await expect(FinishInterview(ID, crypto.randomUUID())).rejects.toThrow(
            'Invalid interview id.',
        )
        await StopInterview(ID)
        const education = {
            ...base,
            target: { kind: 'education', id: null },
            draft: { school: 'MIT' },
        } as never
        await answered(education, OTHER_ID)
        await expect(FinishInterview(OTHER_ID, null)).rejects.toThrow('Invalid interview id.')
    })
})

describe.each([
    {
        kind: 'education',
        make: () => makeEducation({ school: 'CU Boulder', degree: 'B.S.', endMonth: '2018-05' }),
        form: { school: '  MIT ', degree: '', graduated: false, tags: ['C'], bogus: 1 },
        formCopy: {
            school: 'MIT',
            degree: null,
            fieldOfStudy: null,
            gpa: null,
            startMonth: null,
            endMonth: null,
            graduated: false,
            description: null,
            tags: ['C'],
        },
        savedSubject: {
            school: 'CU Boulder',
            degree: 'B.S.',
            endMonth: '2018-05',
            graduated: true,
        },
        tag: 'education_update',
        good: { fieldOfStudy: 'Physics' },
        required: { school: '' },
        gone: 'This education is no longer in your journal.',
        list: 'education' as const,
    },
    {
        kind: 'award',
        make: () => makeAward({ name: 'Hackathon winner', issuer: 'Acme' }),
        form: { name: ' Best paper ', receivedMonth: 'nope', tags: [], workExperienceId: 'x' },
        formCopy: {
            name: 'Best paper',
            issuer: null,
            receivedMonth: null,
            description: null,
            tags: [],
        },
        savedSubject: { name: 'Hackathon winner', issuer: 'Acme' },
        tag: 'award_update',
        good: { issuer: 'IEEE' },
        required: { name: '' },
        gone: 'This award is no longer in your journal.',
        list: 'awards' as const,
    },
])('the $kind interview', (k) => {
    const saved = (id: string) =>
        ({ ...base, target: { kind: k.kind, id } }) as InterviewStartOptions
    const fresh = () =>
        ({
            ...base,
            target: { kind: k.kind, id: null },
            draft: k.form,
        }) as never as InterviewStartOptions
    const changes = (list: unknown[]) => `<${k.tag}>${JSON.stringify(list)}</${k.tag}>`

    it('starts a new one from its form, re-checked, with no entries', async () => {
        const run = await begin(fresh())
        expect(run.copies()[0]).toEqual({ subject: k.formCopy, entries: [] })
        expect(run.cli.options.feature).toBe(`${k.kind}-interview`)
    })

    it('starts a saved one from the journal and marks it in the background', async () => {
        const item = await k.make()
        await (k.kind === 'education'
            ? makeEducation({ school: 'Other' })
            : makeAward({ name: 'Other' }))
        const run = await begin(saved(item.id))
        expect(run.copies()[0]?.subject).toMatchObject(k.savedSubject)
        const listed = backgroundIn(run.cli.sent[0])[k.list]
        expect(listed.filter((e) => e.beingInterviewed)).toHaveLength(1)
        expect(listed.find((e) => e.beingInterviewed)).toMatchObject(
            k.kind === 'education' ? { school: 'CU Boulder' } : { name: 'Hackathon winner' },
        )
        expect(run.cli.sent[0]).toContain('<earlier_interviews>\nNone.\n</earlier_interviews>')
    })

    it.each([
        ['an unknown id', () => crypto.randomUUID()],
        ['an id that is not a uuid', () => 'nope'],
    ])('refuses %s', async (_, id) => {
        await expect(StartInterview(ID, saved(id()), () => {})).rejects.toThrow(k.gone)
        expect(ai.sessions).toHaveLength(0)
    })

    it('refuses a deleted item', async () => {
        const item = await (k.kind === 'education'
            ? makeEducation({ objectDeleted: isoDaysFromNow(-1) })
            : makeAward({ objectDeleted: isoDaysFromNow(-1) }))
        await expect(StartInterview(ID, saved(item.id), () => {})).rejects.toThrow(k.gone)
    })

    it('sets its fields and refuses entries and an empty required field', async () => {
        const run = await answered(fresh())
        run.cli.reply(
            changes([
                { op: 'set', fields: k.good },
                { op: 'add', ref: 'new-1', fields: { title: 'x' } },
                { op: 'set', fields: k.required },
            ]),
        )
        const copy = run.latest() as InterviewWorkingCopy
        expect(copy.subject).toMatchObject({ ...k.formCopy, ...k.good })
        expect(copy.entries).toEqual([])
        expect(run.cli.sent.at(-1)).toContain('This draft has no entries')
        expect(run.cli.sent.at(-1)).toContain("can't be empty")
    })

    it("takes the user's whole edit of its fields, and refuses a partial one", async () => {
        const run = await answered(fresh())
        run.cli.reply('Next question?')
        const edited = { ...k.formCopy, ...k.good }
        const out = await EditInterview(ID, { op: 'set', fields: edited })
        expect(out.workingCopy.subject).toEqual(edited)
        expect(out.note).toBe(`You edited the ${k.kind}`)
        await expect(EditInterview(ID, { op: 'set', fields: k.good })).rejects.toThrow('is missing')
    })

    it('finishes onto the item it was saved as, as its history', async () => {
        await answered(fresh())
        const item = await k.make()
        await FinishInterview(ID, item.id)
        await transcriptsSettled()
        expect(await readTranscript(ID)).toMatchObject({
            state: 'done',
            target: { kind: k.kind, id: item.id },
        })
        const next = await begin(saved(item.id), OTHER_ID)
        expect(next.cli.sent[0]).toContain('User: my answer')
    })
})

it('checks an education’s months whichever way they come', async () => {
    const run = await answered({
        ...base,
        target: { kind: 'education', id: null },
        draft: { school: 'MIT', startMonth: '2020-09' } as never,
    })
    run.cli.reply(
        '<education_update>' +
            JSON.stringify([{ op: 'set', fields: { endMonth: '2019-01' } }]) +
            '</education_update>',
    )
    expect(run.cli.sent.at(-1)).toContain('"endMonth" is before "startMonth"')
})

describe('transcripts from before interview kinds', () => {
    it('are dropped: one saved as version 2 neither reopens nor reads back', async () => {
        const dir = await mkdtemp(path.join(os.tmpdir(), 'two-weeks-transcripts-'))
        initTranscripts(dir)
        const run = await begin(OUTSIDE_WORK)
        run.cli.reply('Hi! First question?')
        await StopInterview(ID)
        await transcriptsSettled()
        expect(await GetOpenInterview(OUTSIDE_WORK.target)).not.toBeNull()

        const file = path.join(dir, `${ID}.json`)
        const saved = JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>
        await writeFile(file, JSON.stringify({ ...saved, version: 2 }))

        expect(await readTranscript(ID)).toBeNull()
        expect(await GetOpenInterview(OUTSIDE_WORK.target)).toBeNull()
    })
})
