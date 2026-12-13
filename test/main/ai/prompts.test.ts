// How agent prompts are loaded and filled, and the contract between the code and
// the real prompts/ folder. A renamed file or a placeholder the code stopped
// filling would otherwise reach the model as a literal "{{draft}}" with no error.
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fillPrompt, initPrompts, readPrompt } from '../../../src/main/ai/prompts'
import { initTranscripts, transcriptsSettled } from '../../../src/main/ai/interviewTranscripts'
import { StartInterview, StopInterview } from '../../../src/main/ai/interview'
import { AppError } from '../../../src/main/handlers/shared'
import { useFakeProvider } from './fakeProvider'

const REAL_PROMPTS = fileURLToPath(new URL('../../../prompts', import.meta.url))

const mocks = vi.hoisted(() => ({
    reads: [] as string[],
    fills: [] as { template: string; values: Record<string, string> }[],
}))

vi.mock('../../../src/main/handlers/userHandler', () => ({
    GetUser: () => Promise.resolve({ firstName: 'Ada' }),
    GetDeviceSettings: () => Promise.resolve({ aiFeaturesEnabled: true }),
}))
vi.mock('../../../src/main/handlers/educationHandler', () => ({
    GetAllEducation: () => Promise.resolve([]),
    GetEducation: () => Promise.resolve({ school: 'Saved', graduated: true, tags: [] }),
}))
vi.mock('../../../src/main/handlers/certificationHandler', () => ({
    GetAllCertifications: () => Promise.resolve([]),
}))
vi.mock('../../../src/main/handlers/awardHandler', () => ({
    GetAllAwards: () => Promise.resolve([]),
    GetAward: () => Promise.resolve({ name: 'Saved', tags: [] }),
}))
vi.mock('../../../src/main/handlers/journalEntryHandler', () => ({
    GetStandaloneJournalEntries: () => Promise.resolve([]),
}))
vi.mock('../../../src/main/handlers/skillHandler', () => ({
    GetAllSkills: () => Promise.resolve([]),
}))
vi.mock('../../../src/main/handlers/workExperienceHandler', () => ({
    GetWorkExperience: () =>
        Promise.resolve({ title: 'Saved', company: null, tags: [], entries: [] }),
}))

// Wraps the real functions so the contract test can see what the interview
// reads and fills without knowing the file or placeholder names itself.
vi.mock('../../../src/main/ai/prompts', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../../../src/main/ai/prompts')>()
    return {
        ...actual,
        readPrompt: (...segments: string[]) => {
            mocks.reads.push(path.join(...segments))
            return actual.readPrompt(...segments)
        },
        fillPrompt: (template: string, values: Record<string, string>) => {
            mocks.fills.push({ template, values })
            return actual.fillPrompt(template, values)
        },
    }
})

const ai = useFakeProvider()

function session() {
    const [first] = ai.sessions
    if (!first) throw new Error('no session was started')
    return first
}

const PLACEHOLDER = /\{\{(\w+)\}\}/g
const placeholdersIn = (text: string) => [
    ...new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1])),
]

describe('fillPrompt', () => {
    it('replaces a placeholder with its value', () => {
        expect(fillPrompt('Hi {{name}}.', { name: 'Ada' })).toBe('Hi Ada.')
    })

    it('replaces every occurrence of a repeated placeholder', () => {
        expect(fillPrompt('{{a}}-{{b}}-{{a}}', { a: '1', b: '2' })).toBe('1-2-1')
    })

    it('leaves a placeholder with no value as written', () => {
        expect(fillPrompt('Hi {{name}}, {{other}}.', { name: 'Ada' })).toBe('Hi Ada, {{other}}.')
    })

    it('leaves names inherited from Object.prototype as written', () => {
        expect(fillPrompt('{{toString}} {{constructor}}', {})).toBe('{{toString}} {{constructor}}')
    })

    it('replaces with an empty string value rather than leaving the placeholder', () => {
        expect(fillPrompt('[{{x}}]', { x: '' })).toBe('[]')
    })

    it('ignores values nothing refers to', () => {
        expect(fillPrompt('plain', { unused: 'x' })).toBe('plain')
    })

    it.each([
        ['{name}', '{name}'],
        ['{{ name }}', '{{ name }}'],
        ['{{na-me}}', '{{na-me}}'],
        ['{{}}', '{{}}'],
        ['{{{name}}', '{Ada'],
        ['${name}', '${name}'],
        ['{{NAME}}', '{{NAME}}'],
    ])('does not treat %j as a placeholder (result %j)', (template, expected) => {
        expect(fillPrompt(template, { name: 'Ada' })).toBe(expected)
    })

    it('does not re-expand placeholders inside a value', () => {
        expect(fillPrompt('{{a}}', { a: '{{b}}', b: 'x' })).toBe('{{b}}')
    })

    it('inserts values literally, including $ replacement patterns', () => {
        expect(fillPrompt('{{a}}', { a: "$& $1 $$ $'" })).toBe("$& $1 $$ $'")
    })
})

describe('readPrompt', () => {
    let dir: string

    beforeEach(async () => {
        dir = await mkdtemp(path.join(os.tmpdir(), 'two-weeks-prompts-'))
        initPrompts(dir)
    })

    afterEach(() => rm(dir, { recursive: true, force: true }))

    it('reads a file, trimmed', async () => {
        await writeFile(path.join(dir, 'a.md'), '\n\n  Hello {{x}}  \n\n')
        expect(await readPrompt('a.md')).toBe('Hello {{x}}')
    })

    it('joins segments under the folder', async () => {
        await mkdir(path.join(dir, 'sub'))
        await writeFile(path.join(dir, 'sub', 'b.md'), 'nested')
        expect(await readPrompt('sub', 'b.md')).toBe('nested')
    })

    it('reads fresh each time, so an edit applies without a restart', async () => {
        const file = path.join(dir, 'c.md')
        await writeFile(file, 'one')
        expect(await readPrompt('c.md')).toBe('one')
        await writeFile(file, 'two')
        expect(await readPrompt('c.md')).toBe('two')
    })

    it('keeps non-ASCII text intact', async () => {
        await writeFile(path.join(dir, 'd.md'), '4h → 5m — café')
        expect(await readPrompt('d.md')).toBe('4h → 5m — café')
    })

    it('throws an AppError naming the file when it is missing', async () => {
        const error = await readPrompt('nope.md').catch((e: unknown) => e)
        expect(error).toBeInstanceOf(AppError)
        expect((error as AppError).message).toBe(
            `Missing prompt file: ${path.join(dir, 'nope.md')}`,
        )
    })

    it('throws the same error when the path is a folder', async () => {
        await mkdir(path.join(dir, 'folder'))
        await expect(readPrompt('folder')).rejects.toThrow(/^Missing prompt file: /)
    })

    it('follows initPrompts when it points somewhere else', async () => {
        const other = await mkdtemp(path.join(os.tmpdir(), 'two-weeks-prompts-'))
        try {
            await writeFile(path.join(other, 'a.md'), 'elsewhere')
            initPrompts(other)
            expect(await readPrompt('a.md')).toBe('elsewhere')
        } finally {
            await rm(other, { recursive: true, force: true })
        }
    })
})

describe('readPrompt before initPrompts', () => {
    it('refuses with a plain error', async () => {
        vi.resetModules()
        const fresh = await vi.importActual<typeof import('../../../src/main/ai/prompts')>(
            '../../../src/main/ai/prompts',
        )
        await expect(fresh.readPrompt('a.md')).rejects.toThrow('initPrompts() has not been called')
    })
})

describe('the real work-experience-interview prompts', () => {
    const FOLDER = path.join(REAL_PROMPTS, 'work-experience-interview')
    let sessionId = ''

    beforeEach(async () => {
        initPrompts(REAL_PROMPTS)
        initTranscripts(await mkdtemp(path.join(os.tmpdir(), 'two-weeks-transcripts-')))
        mocks.reads.length = 0
        mocks.fills.length = 0
        sessionId = crypto.randomUUID()
        await StartInterview(
            sessionId,
            {
                model: 'fake-large',
                effort: 'low',
                target: { kind: 'job', id: null },
                draft: { title: 'Dev' },
            } as never,
            () => {},
        )
        session().endTurn()
    })

    afterEach(async () => {
        await StopInterview(sessionId)
        if (reviewId) await StopInterview(reviewId)
        if (resumeId) await StopInterview(resumeId)
        reviewId = ''
        resumeId = ''
    })

    /** Picks the first interview up in a new session with an answer, as after a restart. */
    let resumeId = ''
    async function resumeFirst() {
        await StopInterview(sessionId)
        resumeId = crypto.randomUUID()
        await StartInterview(
            resumeId,
            {
                model: 'fake-large',
                effort: 'low',
                target: { kind: 'job', id: null },
                draft: { title: 'Dev' },
                transcriptId: sessionId,
                resume: { message: 'Go on' },
            } as never,
            () => {},
        )
    }

    /** A saved job's interview too, which reads files a new job's does not. */
    let reviewId = ''
    async function startReview() {
        reviewId = crypto.randomUUID()
        await StartInterview(
            reviewId,
            {
                model: 'fake-large',
                effort: 'low',
                target: { kind: 'job', id: crypto.randomUUID() },
            },
            () => {},
        )
    }

    /** Files read from the interview's folder; the shared ones are checked in taskPrompts.test.ts. */
    const ownReads = () =>
        mocks.reads
            .filter((r) => path.dirname(r) === 'work-experience-interview')
            .map((r) => path.basename(r))

    it('has every file the interview reads', async () => {
        await startReview()
        const onDisk = await readdir(FOLDER)
        const read = ownReads()
        expect(read.length).toBeGreaterThan(0)
        expect(onDisk).toEqual(expect.arrayContaining(read))
    })

    it('has no file the interview never reads', async () => {
        await startReview()
        await resumeFirst()
        const read = new Set(ownReads())
        expect((await readdir(FOLDER)).filter((f) => !read.has(f))).toEqual([])
    })

    it('fills exactly the placeholders the filled templates contain', async () => {
        await startReview()
        await resumeFirst()
        expect(mocks.fills.length).toBeGreaterThan(0)
        for (const { template, values } of mocks.fills) {
            expect(Object.keys(values).sort()).toEqual(placeholdersIn(template).sort())
        }
    })

    it('sends an opening message with no placeholder left in it', () => {
        const [opening] = session().sent
        expect(opening).not.toMatch(PLACEHOLDER)
        expect(opening).toContain('Ada')
        expect(opening).toContain('"title": "Dev"')
    })

    it('uses no placeholders in the files the code does not fill', () => {
        const filled = new Set(mocks.fills.map((f) => f.template))
        const { systemPrompt } = session().options
        expect(filled.has(systemPrompt)).toBe(false)
        expect(systemPrompt).not.toMatch(PLACEHOLDER)
    })

    it('builds the system prompt from the instructions, the writing rules, the tagged-input rule, the update format and the canary', async () => {
        const read = async (...segments: string[]) =>
            (await readFile(path.join(REAL_PROMPTS, ...segments), 'utf8')).trim()
        expect(session().options.systemPrompt).toBe(
            [
                await read('work-experience-interview', 'system.md'),
                await read('shared', 'writing-rules.md'),
                await read('shared', 'tagged-input.md'),
                await read('work-experience-interview', 'update-format.md'),
                await read('shared', 'canary.md'),
            ].join('\n\n'),
        )
    })
})

// The same contract for the other kinds, each started every way it can be: new (if it has a
// form), saved, and resumed. Outside work is a section, always saved.
describe.each([
    { kind: 'outsideWork', folder: 'outside-work-interview', form: null },
    { kind: 'education', folder: 'education-interview', form: { school: 'MIT' } },
    { kind: 'award', folder: 'award-interview', form: { name: 'Best paper' } },
])('the real $folder prompts', ({ kind, folder, form }) => {
    const ids: string[] = []
    const startWith = async (options: Record<string, unknown>) => {
        const id = crypto.randomUUID()
        ids.push(id)
        await StartInterview(
            id,
            { model: 'fake-large', effort: 'low', ...options } as never,
            () => {},
        )
        return id
    }

    beforeEach(async () => {
        initPrompts(REAL_PROMPTS)
        initTranscripts(await mkdtemp(path.join(os.tmpdir(), 'two-weeks-transcripts-')))
        mocks.reads.length = 0
        mocks.fills.length = 0
        const savedId = form ? crypto.randomUUID() : null
        if (form) await startWith({ target: { kind, id: null }, draft: form })
        const first = await startWith({ target: { kind, id: savedId } })
        // Its opening turn ends, which writes the transcript a resume reads.
        ai.last.endTurn()
        await transcriptsSettled()
        await StopInterview(first)
        await startWith({
            target: { kind, id: savedId },
            transcriptId: first,
            resume: { message: 'Go on' },
        })
    })

    afterEach(async () => {
        for (const id of ids.splice(0)) await StopInterview(id)
    })

    const ownReads = () =>
        new Set(mocks.reads.filter((r) => path.dirname(r) === folder).map((r) => path.basename(r)))

    it('has exactly the files the interview reads', async () => {
        const onDisk = await readdir(path.join(REAL_PROMPTS, folder))
        expect([...ownReads()].sort()).toEqual(onDisk.sort())
    })

    it('fills exactly the placeholders the filled templates contain', () => {
        expect(mocks.fills.length).toBeGreaterThan(0)
        for (const { template, values } of mocks.fills) {
            expect(Object.keys(values).sort()).toEqual(placeholdersIn(template).sort())
        }
    })

    it('sends openings with no placeholder left in them', () => {
        expect(ai.sessions.length).toBeGreaterThan(0)
        for (const s of ai.sessions) expect(s.sent[0]).not.toMatch(PLACEHOLDER)
    })
})
